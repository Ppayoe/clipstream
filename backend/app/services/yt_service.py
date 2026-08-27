import os
import re
import shutil
import zipfile
import asyncio
import subprocess
from pathlib import Path
from typing import Dict, List, Any, Optional, Tuple
import yt_dlp
import static_ffmpeg

from ..config import DOWNLOADS_DIR, TEMP_DIR
from ..models.schemas import (
    MetadataResponse,
    VideoFormat,
    SubtitleTrack,
    Chapter,
    PlaylistEntry,
    DownloadRequest,
    ClipDownloadRequest,
    ClipSegment,
    JobStatus,
)
from .storage_service import storage_service
from .job_manager import job_manager, format_bytes, format_seconds

def get_ffmpeg_paths():
    """Dynamically get ffmpeg and ffprobe paths without blocking module imports."""
    ff = shutil.which("ffmpeg")
    fp = shutil.which("ffprobe")
    if not ff or not fp:
        try:
            import static_ffmpeg
            static_ffmpeg.add_paths()
            ff = shutil.which("ffmpeg") or ff or "ffmpeg"
            fp = shutil.which("ffprobe") or fp or "ffprobe"
        except Exception:
            pass
    return ff or "ffmpeg", fp or "ffprobe"


def parse_time_to_seconds(time_val: Any) -> float:
    """Parses various time formats (float, int, 'HH:MM:SS', 'MM:SS', 'SS.ms') into seconds."""
    if isinstance(time_val, (int, float)):
        return float(time_val)
    if not isinstance(time_val, str):
        return 0.0

    time_val = time_val.strip()
    if not time_val:
        return 0.0

    if ":" in time_val:
        parts = time_val.split(":")
        try:
            if len(parts) == 3:
                return float(parts[0]) * 3600 + float(parts[1]) * 60 + float(parts[2])
            elif len(parts) == 2:
                return float(parts[0]) * 60 + float(parts[1])
        except ValueError:
            return 0.0
    try:
        return float(time_val)
    except ValueError:
        return 0.0


def sanitize_filename(name: str) -> str:
    """Sanitizes file name to prevent directory traversal or illegal characters."""
    clean = re.sub(r'[\\/*?:"<>|]', "_", name)
    clean = clean.strip(". ")
    return clean[:120] if clean else "video"


class YTService:
    def __init__(self):
        self.ffmpeg_path, self.ffprobe_path = get_ffmpeg_paths()

    def get_cookie_file(self) -> Optional[str]:
        """Finds the most valid, non-empty cookie file on the system, with support for env var contents."""
        # 1. Check if raw cookie content is provided via environment variables (ideal for Azure App Settings)
        raw_env_content = (
            os.environ.get("YTDLP_COOKIES_CONTENT")
            or os.environ.get("COOKIES_CONTENT")
            or os.environ.get("COOKIES_B64")
        )
        if raw_env_content and len(raw_env_content.strip()) > 30:
            try:
                import base64
                text_content = raw_env_content.strip()
                # Check if base64 encoded
                if not text_content.startswith("#") and "youtube" not in text_content and len(text_content) > 60:
                    try:
                        decoded = base64.b64decode(text_content).decode("utf-8", errors="ignore")
                        if "youtube.com" in decoded or "COOKIE" in decoded or "# Netscape" in decoded:
                            text_content = decoded
                    except Exception:
                        pass

                env_cookie_path = Path("/tmp/cookies.txt") if os.name != "nt" else (TEMP_DIR / "env_cookies.txt")
                env_cookie_path.parent.mkdir(parents=True, exist_ok=True)
                with open(env_cookie_path, "w", encoding="utf-8") as f:
                    f.write(text_content)
                if env_cookie_path.exists() and env_cookie_path.stat().st_size > 30:
                    return str(env_cookie_path)
            except Exception as e:
                print(f"[Cookies] Notice processing env cookie content: {e}")

        # 2. Check candidate file paths
        cookie_candidates = [
            str(Path(__file__).parent.parent.parent / "cookies.txt"),  # bundled with app
            "/tmp/cookies.txt",                                       # dynamically saved cookies
            os.environ.get("YTDLP_COOKIES_PATH"),
            os.environ.get("COOKIES_FILE"),
            "/home/site/wwwroot/cookies.txt",
            "cookies.txt",
            str(TEMP_DIR / "cookies.txt"),
        ]

        valid_candidates = []
        for cp in cookie_candidates:
            if cp and os.path.exists(cp) and os.path.isfile(cp):
                try:
                    sz = os.path.getsize(cp)
                    if sz > 30:
                        valid_candidates.append((sz, cp))
                except Exception:
                    pass

        if valid_candidates:
            valid_candidates.sort(key=lambda x: x[0], reverse=True)
            return valid_candidates[0][1]
        return None

    def get_base_ydl_opts(self, use_cookies: bool = True, clients: Optional[List[str]] = None) -> Dict[str, Any]:
        cookie_file = self.get_cookie_file() if use_cookies else None

        # Preferred clients: visionos + tv_embedded provide unthrottled 4K HDR & all audio codecs without bot challenges
        player_clients = clients or ["visionos", "tv_embedded", "android"]

        opts: Dict[str, Any] = {
            "quiet": True,
            "no_warnings": True,
            "nocheckcertificate": True,
            "ignoreerrors": False,
            "geo_bypass": True,
            "extractor_args": {
                "youtube": {
                    "player_client": player_clients,
                    "player_skip": ["configs"],
                }
            },
            "http_headers": {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
                "Accept-Language": "en-US,en;q=0.9",
            },
        }

        if cookie_file:
            opts["cookiefile"] = cookie_file

        if self.ffmpeg_path:
            opts["ffmpeg_location"] = str(Path(self.ffmpeg_path).parent)
        return opts

    def test_cookies_validity(self, cookie_path: Optional[str] = None) -> Dict[str, Any]:
        """Tests if cookies are active and properly authenticated with YouTube."""
        target_path = cookie_path or self.get_cookie_file()
        if not target_path or not os.path.exists(target_path):
            return {
                "configured": False,
                "valid": False,
                "message": "No cookie file found. Running in high-performance VisionOS/TV mode.",
                "has_auth_cookies": False,
                "formats_count": 0,
            }

        # Check for key authentication cookies
        has_auth = False
        try:
            with open(target_path, "r", encoding="utf-8", errors="ignore") as f:
                content = f.read()
                if "LOGIN_INFO" in content or "SAPISID" in content or "SSID" in content or "__Secure-1PSID" in content:
                    has_auth = True
        except Exception:
            pass

        test_url = "https://www.youtube.com/watch?v=aqz-KE-bpKQ"
        try:
            test_opts = {
                "quiet": True,
                "no_warnings": True,
                "nocheckcertificate": True,
                "cookiefile": target_path,
                "extractor_args": {"youtube": {"player_client": ["visionos", "tv_embedded", "web"]}},
            }
            with yt_dlp.YoutubeDL(test_opts) as ydl:
                info = ydl.extract_info(test_url, download=False)
                fmts = len([f for f in info.get("formats", []) if f.get("vcodec") != "none" or f.get("acodec") != "none"])
                return {
                    "configured": True,
                    "valid": True,
                    "message": f"Cookies active & verified ({fmts} media streams available).",
                    "has_auth_cookies": has_auth,
                    "formats_count": fmts,
                    "cookie_path": target_path,
                    "cookie_size_bytes": os.path.getsize(target_path),
                }
        except Exception as e:
            return {
                "configured": True,
                "valid": False,
                "message": f"Cookie verification notice: {str(e)[:100]}. System will auto-fallback to VisionOS/TV mode.",
                "has_auth_cookies": has_auth,
                "formats_count": 0,
                "cookie_path": target_path,
            }

    async def extract_metadata(self, url: str) -> MetadataResponse:
        """Extracts comprehensive metadata from URL without downloading."""
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(None, self._sync_extract_metadata, url)

    def _sync_extract_metadata(self, url: str) -> MetadataResponse:
        is_yt = "youtube" in url.lower() or "youtu.be" in url.lower()
        info = None
        last_error = None

        # Strategy Pipeline:
        # 1. Preferred Multi-client with cookies (if present)
        # 2. VisionOS + TV Embedded (zero-bot, full 4K) without cookies
        # 3. Android client with native mobile UA
        # 4. Web fallback
        strategies = []
        if is_yt:
            strategies = [
                {"use_cookies": True, "clients": ["visionos", "tv_embedded", "android"], "ua": None},
                {"use_cookies": False, "clients": ["visionos", "tv_embedded"], "ua": None},
                {"use_cookies": False, "clients": ["android"], "ua": "com.google.android.youtube/19.29.37 (Linux; U; Android 14; US) gzip"},
                {"use_cookies": True, "clients": ["web", "mweb"], "ua": None},
                {"use_cookies": False, "clients": ["web", "mweb"], "ua": None},
            ]
        else:
            strategies = [
                {"use_cookies": True, "clients": None, "ua": None},
                {"use_cookies": False, "clients": None, "ua": None},
            ]

        for strat in strategies:
            try:
                opts = self.get_base_ydl_opts(use_cookies=strat["use_cookies"], clients=strat.get("clients"))
                opts["extract_flat"] = "in_playlist"
                if strat.get("ua"):
                    opts["http_headers"] = {"User-Agent": strat["ua"]}

                with yt_dlp.YoutubeDL(opts) as ydl:
                    candidate = ydl.extract_info(url, download=False)
                    if candidate:
                        c_formats = [f for f in candidate.get("formats", []) if f.get("vcodec") != "none" or f.get("acodec") != "none"]
                        # Accept candidate if it has formats or is a playlist
                        if len(c_formats) > 0 or candidate.get("_type") == "playlist" or "entries" in candidate:
                            info = candidate
                            break
                        elif not info:
                            info = candidate
            except Exception as e:
                last_error = e

        if not info:
            raise ValueError(f"Failed to fetch metadata: {str(last_error)}")

        if not info:
            raise ValueError("No video metadata found for this URL.")

        is_playlist = info.get("_type") == "playlist" or "entries" in info
        video_id = info.get("id", "unknown")
        title = info.get("title", "Unknown Title")
        duration = float(info.get("duration") or 0)
        uploader = info.get("uploader") or info.get("channel") or info.get("creator") or ""
        view_count = info.get("view_count")
        description = (info.get("description") or "")[:500]
        thumbnail = info.get("thumbnail")
        webpage_url = info.get("webpage_url") or url
        extractor = info.get("extractor_key") or info.get("extractor")

        # Collect thumbnails
        thumbnails_list: List[str] = []
        if info.get("thumbnails"):
            for t in info["thumbnails"]:
                if t.get("url"):
                    thumbnails_list.append(t["url"])
        if thumbnail and thumbnail not in thumbnails_list:
            thumbnails_list.insert(0, thumbnail)

        # Parse formats
        formats_list: List[VideoFormat] = []
        audio_formats_list: List[VideoFormat] = []
        raw_formats = info.get("formats", [])

        # Process and categorize formats
        seen_resolutions = set()
        for f in raw_formats:
            f_id = str(f.get("format_id", ""))
            ext = f.get("ext", "mp4")
            vcodec = f.get("vcodec", "none")
            acodec = f.get("acodec", "none")
            width = f.get("width")
            height = f.get("height")
            fps = f.get("fps")
            filesize = f.get("filesize") or f.get("filesize_approx")
            format_note = f.get("format_note")
            tbr = f.get("tbr")
            vbr = f.get("vbr")
            abr = f.get("abr")

            is_video = vcodec != "none" and vcodec is not None
            is_audio = acodec != "none" and acodec is not None

            res_str = f"{height}p" if height else (f"{width}x{height}" if width and height else None)

            vf = VideoFormat(
                format_id=f_id,
                ext=ext,
                resolution=res_str,
                width=width,
                height=height,
                fps=fps,
                vcodec=vcodec if is_video else None,
                acodec=acodec if is_audio else None,
                filesize=filesize,
                filesize_str=format_bytes(filesize) if filesize else None,
                format_note=format_note,
                tbr=tbr,
                vbr=vbr,
                abr=abr,
                is_audio_only=is_audio and not is_video,
                is_video_only=is_video and not is_audio,
                is_combined=is_video and is_audio,
            )

            if vf.is_audio_only:
                audio_formats_list.append(vf)
            elif is_video:
                formats_list.append(vf)

        # Parse subtitles
        subtitles_list: List[SubtitleTrack] = []
        subs_dict = info.get("subtitles", {})
        auto_subs_dict = info.get("automatic_captions", {})

        for lang, entries in subs_dict.items():
            name = entries[0].get("name", lang) if entries else lang
            subtitles_list.append(SubtitleTrack(lang=lang, name=name, is_auto=False))

        for lang, entries in auto_subs_dict.items():
            if lang not in subs_dict:
                name = (entries[0].get("name", lang) if entries else lang) + " (Auto)"
                subtitles_list.append(SubtitleTrack(lang=lang, name=name, is_auto=True))

        # Parse chapters
        chapters_list: List[Chapter] = []
        for ch in info.get("chapters") or []:
            st = float(ch.get("start_time", 0))
            et = float(ch.get("end_time", 0))
            chapters_list.append(
                Chapter(
                    title=ch.get("title", f"Chapter {len(chapters_list)+1}"),
                    start_time=st,
                    end_time=et,
                    start_str=format_seconds(st),
                    end_str=format_seconds(et),
                )
            )

        # Parse playlist entries
        playlist_entries: List[PlaylistEntry] = []
        if is_playlist:
            raw_entries = info.get("entries") or []
            for idx, entry in enumerate(raw_entries):
                if not entry:
                    continue
                e_id = entry.get("id", str(idx))
                e_title = entry.get("title", f"Item #{idx+1}")
                e_dur = float(entry.get("duration") or 0)
                e_thumb = entry.get("thumbnail") or (entry.get("thumbnails", [{}])[0].get("url") if entry.get("thumbnails") else None)
                e_url = entry.get("url") or entry.get("webpage_url") or f"https://www.youtube.com/watch?v={e_id}"
                playlist_entries.append(
                    PlaylistEntry(
                        id=e_id,
                        title=e_title,
                        duration=e_dur,
                        duration_str=format_seconds(e_dur),
                        thumbnail=e_thumb,
                        url=e_url,
                        index=idx + 1,
                    )
                )

        return MetadataResponse(
            id=video_id,
            url=url,
            title=title,
            duration=duration,
            duration_str=format_seconds(duration),
            thumbnail=thumbnail,
            thumbnails=thumbnails_list[:6],
            uploader=uploader,
            channel=uploader,
            view_count=view_count,
            description=description,
            formats=formats_list,
            audio_formats=audio_formats_list,
            subtitles=subtitles_list,
            chapters=chapters_list,
            is_playlist=is_playlist,
            playlist_count=len(playlist_entries) if is_playlist else 0,
            playlist_entries=playlist_entries,
            webpage_url=webpage_url,
            extractor=extractor,
        )

    async def execute_download(self, job_id: str, req: DownloadRequest):
        """Processes standard video or audio downloads with full options."""
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(None, self._sync_download, job_id, req, loop)

    def _sync_download(self, job_id: str, req: DownloadRequest, loop: asyncio.AbstractEventLoop):
        job_dir = storage_service.get_job_dir(job_id)
        job_temp = storage_service.get_job_temp_dir(job_id)

        # Progress hook
        def progress_hook(d: Dict[str, Any]):
            if job_manager.is_cancelled(job_id):
                raise Exception("Download cancelled by user.")

            status = d.get("status")
            if status == "downloading":
                downloaded = d.get("downloaded_bytes", 0)
                total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
                speed = d.get("speed") or 0.0
                eta = d.get("eta")

                percent = 0.0
                if total > 0:
                    percent = (downloaded / total) * 100.0

                asyncio.run_coroutine_threadsafe(
                    job_manager.update_job_progress(
                        job_id=job_id,
                        percent=percent,
                        downloaded_bytes=downloaded,
                        total_bytes=total,
                        speed_bytes=speed,
                        eta_seconds=eta,
                        stage_text=f"Downloading stream ({percent:.1f}%)",
                    ),
                    loop,
                )
            elif status == "finished":
                asyncio.run_coroutine_threadsafe(
                    job_manager.update_job_status(
                        job_id=job_id,
                        status=JobStatus.PROCESSING,
                        stage_text="Processing and merging media formats with ffmpeg...",
                    ),
                    loop,
                )

        opts = self.get_base_ydl_opts()
        opts["outtmpl"] = str(job_dir / "%(title).100s [%(id)s].%(ext)s")
        opts["paths"] = {"temp": str(job_temp), "home": str(job_dir)}
        opts["progress_hooks"] = [progress_hook]

        # Rate limiting
        if req.rate_limit:
            opts["ratelimit"] = req.rate_limit

        # Proxy
        if req.proxy:
            opts["proxy"] = req.proxy

        # Playlist items
        if req.playlist_items:
            opts["playlist_items"] = req.playlist_items

        postprocessors = []

        # Format selection
        if req.media_type == "audio":
            opts["format"] = "bestaudio/best"
            postprocessors.append(
                {
                    "key": "FFmpegExtractAudio",
                    "preferredcodec": req.audio_format or "mp3",
                    "preferredquality": req.audio_quality or "320",
                }
            )
        else:
            # Video quality selection
            if req.video_quality and req.video_quality != "best":
                # Extract height integer (e.g. '1080p' -> 1080)
                h_match = re.search(r"\d+", req.video_quality)
                if h_match:
                    h = h_match.group(0)
                    opts["format"] = f"bestvideo[height<={h}]+bestaudio/best[height<={h}]/best"
                else:
                    opts["format"] = "bestvideo+bestaudio/best"
            elif req.format_id and req.format_id != "best":
                # Selected specific format
                opts["format"] = f"{req.format_id}+bestaudio/best"
            else:
                opts["format"] = "bestvideo+bestaudio/best"

            opts["merge_output_format"] = "mp4"

        # Subtitles
        if req.embed_subs and req.sub_langs:
            opts["writesubtitles"] = True
            opts["subtitleslangs"] = req.sub_langs
            postprocessors.append({"key": "FFmpegEmbedSubtitle"})
        elif req.write_subs and req.sub_langs:
            opts["writesubtitles"] = True
            opts["subtitleslangs"] = req.sub_langs

        # Metadata & Chapters
        if req.embed_metadata:
            postprocessors.append({"key": "FFmpegMetadata", "add_chapters": req.embed_chapters, "add_metadata": True})

        # Thumbnail embedding
        if req.embed_thumbnail and req.media_type == "audio":
            opts["writethumbnail"] = True
            postprocessors.append({"key": "EmbedThumbnail"})

        # SponsorBlock
        if req.sponsorblock:
            postprocessors.append(
                {
                    "key": "SponsorBlock",
                    "categories": req.sponsorblock_categories or ["sponsor", "selfpromo", "interaction"],
                    "when": "after_filter",
                }
            )
            postprocessors.append({"key": "ModifyChapters", "remove_sponsor_segments": req.sponsorblock_categories})

        if postprocessors:
            opts["postprocessors"] = postprocessors

        try:
            asyncio.run_coroutine_threadsafe(
                job_manager.update_job_status(job_id=job_id, status=JobStatus.DOWNLOADING, stage_text="Connecting to source..."),
                loop,
            )

            info = None
            try:
                with yt_dlp.YoutubeDL(opts) as ydl:
                    info = ydl.extract_info(req.url, download=True)
            except Exception as dl_err:
                if "youtube" in req.url.lower() or "youtu.be" in req.url.lower():
                    fallbacks = [
                        {"clients": ["visionos", "tv_embedded"], "use_cookies": False, "ua": None},
                        {"clients": ["android"], "use_cookies": False, "ua": "com.google.android.youtube/19.29.37 (Linux; U; Android 14; US) gzip"},
                        {"clients": ["web"], "use_cookies": False, "ua": None},
                    ]
                    last_fb_err = dl_err
                    for fb in fallbacks:
                        try:
                            fb_opts = dict(opts)
                            if not fb.get("use_cookies", True):
                                fb_opts.pop("cookiefile", None)
                            if fb.get("ua"):
                                fb_opts["http_headers"] = {"User-Agent": fb["ua"]}
                            fb_opts["extractor_args"] = {"youtube": {"player_client": fb["clients"], "player_skip": ["configs"]}}
                            with yt_dlp.YoutubeDL(fb_opts) as fb_ydl:
                                info = fb_ydl.extract_info(req.url, download=True)
                                if info:
                                    break
                        except Exception as fb_e:
                            last_fb_err = fb_e
                    if not info:
                        raise last_fb_err
                else:
                    raise dl_err

            title = info.get("title", "Downloaded Video")
            thumbnail = info.get("thumbnail")
            dur = float(info.get("duration") or 0)

            # Locate downloaded file
            out_file = storage_service.find_job_output_file(job_id)
            if not out_file or not out_file.exists():
                raise FileNotFoundError("Output file was not generated.")

            file_size = out_file.stat().st_size
            file_name = out_file.name

            asyncio.run_coroutine_threadsafe(
                job_manager.update_job_status(
                    job_id=job_id,
                    status=JobStatus.COMPLETED,
                    stage_text="Download and processing complete!",
                    file_name=file_name,
                    file_size=file_size,
                    download_url=f"/api/download/{job_id}/file",
                    title=title,
                    thumbnail=thumbnail,
                    duration_str=format_seconds(dur),
                ),
                loop,
            )
        except Exception as e:
            if not job_manager.is_cancelled(job_id):
                asyncio.run_coroutine_threadsafe(
                    job_manager.update_job_status(
                        job_id=job_id,
                        status=JobStatus.ERROR,
                        stage_text="Download failed",
                        error=str(e),
                    ),
                    loop,
                )

    async def execute_clip_download(self, job_id: str, req: ClipDownloadRequest):
        """Processes segment/clip downloading with single/multi segment cut and merge/zip."""
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(None, self._sync_clip_download, job_id, req, loop)

    def _sync_clip_download(self, job_id: str, req: ClipDownloadRequest, loop: asyncio.AbstractEventLoop):
        job_dir = storage_service.get_job_dir(job_id)
        job_temp = storage_service.get_job_temp_dir(job_id)

        # Standardize segments
        parsed_segments: List[Tuple[float, float, str]] = []
        for idx, seg in enumerate(req.segments):
            st = parse_time_to_seconds(seg.start)
            et = parse_time_to_seconds(seg.end)
            if et <= st:
                et = st + 10.0  # default 10s if invalid
            label = seg.label or f"clip_{idx+1}_{format_seconds(st).replace(':', '-')}_to_{format_seconds(et).replace(':', '-')}"
            parsed_segments.append((st, et, label))

        if not parsed_segments:
            raise ValueError("At least one valid segment must be specified.")

        asyncio.run_coroutine_threadsafe(
            job_manager.update_job_status(
                job_id=job_id,
                status=JobStatus.DOWNLOADING,
                stage_text=f"Fetching video stream for {len(parsed_segments)} segment(s)...",
            ),
            loop,
        )

        # Progress hook
        def progress_hook(d: Dict[str, Any]):
            if job_manager.is_cancelled(job_id):
                raise Exception("Download cancelled by user.")

            status = d.get("status")
            if status == "downloading":
                downloaded = d.get("downloaded_bytes", 0)
                total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
                speed = d.get("speed") or 0.0
                eta = d.get("eta")

                percent = 0.0
                if total > 0:
                    percent = (downloaded / total) * 100.0

                asyncio.run_coroutine_threadsafe(
                    job_manager.update_job_progress(
                        job_id=job_id,
                        percent=percent,
                        downloaded_bytes=downloaded,
                        total_bytes=total,
                        speed_bytes=speed,
                        eta_seconds=eta,
                        stage_text=f"Downloading segment media ({percent:.1f}%)",
                    ),
                    loop,
                )

        # Build download_ranges for yt-dlp to download only sections if supported
        sections_ranges = [(st, et) for st, et, _ in parsed_segments]
        
        opts = self.get_base_ydl_opts()
        opts["outtmpl"] = str(job_temp / "source_video.%(ext)s")
        opts["paths"] = {"temp": str(job_temp), "home": str(job_temp)}
        opts["progress_hooks"] = [progress_hook]
        opts["download_ranges"] = yt_dlp.utils.download_range_func(None, sections_ranges)

        if req.audio_only:
            opts["format"] = "bestaudio/best"
        else:
            if req.video_quality and req.video_quality != "best":
                h_match = re.search(r"\d+", req.video_quality)
                if h_match:
                    h = h_match.group(0)
                    opts["format"] = f"bestvideo[height<={h}]+bestaudio/best[height<={h}]/best"
                else:
                    opts["format"] = "bestvideo+bestaudio/best"
            else:
                opts["format"] = "bestvideo+bestaudio/best"
            opts["merge_output_format"] = "mp4"

        try:
            info = None
            try:
                with yt_dlp.YoutubeDL(opts) as ydl:
                    info = ydl.extract_info(req.url, download=True)
            except Exception as clip_err:
                if "youtube" in req.url.lower() or "youtu.be" in req.url.lower():
                    fallbacks = [
                        {"clients": ["visionos", "tv_embedded"], "use_cookies": False, "ua": None},
                        {"clients": ["android"], "use_cookies": False, "ua": "com.google.android.youtube/19.29.37 (Linux; U; Android 14; US) gzip"},
                        {"clients": ["web"], "use_cookies": False, "ua": None},
                    ]
                    last_fb_err = clip_err
                    for fb in fallbacks:
                        try:
                            fb_opts = dict(opts)
                            if not fb.get("use_cookies", True):
                                fb_opts.pop("cookiefile", None)
                            if fb.get("ua"):
                                fb_opts["http_headers"] = {"User-Agent": fb["ua"]}
                            fb_opts["extractor_args"] = {"youtube": {"player_client": fb["clients"], "player_skip": ["configs"]}}
                            with yt_dlp.YoutubeDL(fb_opts) as fb_ydl:
                                info = fb_ydl.extract_info(req.url, download=True)
                                if info:
                                    break
                        except Exception as fb_e:
                            last_fb_err = fb_e
                    if not info:
                        raise last_fb_err
                else:
                    raise clip_err

            title = info.get("title", "Clipped Video")
            thumbnail = info.get("thumbnail")
            orig_dur = float(info.get("duration") or 0)

            # Find source file in job_temp
            temp_files = [f for f in job_temp.iterdir() if f.is_file() and not f.name.endswith(".part")]
            if not temp_files:
                raise FileNotFoundError("Source stream for clipping was not downloaded.")
            temp_files.sort(key=lambda x: x.stat().st_size, reverse=True)
            source_file = temp_files[0]

            asyncio.run_coroutine_threadsafe(
                job_manager.update_job_status(
                    job_id=job_id,
                    status=JobStatus.PROCESSING,
                    stage_text=f"Precision trimming {len(parsed_segments)} segment(s) using ffmpeg...",
                    title=title,
                    thumbnail=thumbnail,
                ),
                loop,
            )

            # Process segments using ffmpeg
            segment_files: List[Path] = []
            clean_title = sanitize_filename(title)
            out_ext = req.output_format or ("mp3" if req.audio_only else "mp4")

            for idx, (st, et, label) in enumerate(parsed_segments):
                seg_duration = et - st
                seg_out = job_dir / f"{clean_title}_clip_{idx+1}_{format_seconds(st).replace(':', '-')}_to_{format_seconds(et).replace(':', '-')}.{out_ext}"

                # If single segment, source_file is already cut to the section by yt-dlp download_ranges
                if len(parsed_segments) == 1:
                    ffmpeg_cmd = [self.ffmpeg_path, "-y", "-i", str(source_file)]
                else:
                    ffmpeg_cmd = [self.ffmpeg_path, "-y", "-ss", str(st), "-i", str(source_file), "-t", str(seg_duration)]

                if req.audio_only:
                    if req.mode == "copy" and out_ext in ["m4a", "aac", "opus"]:
                        ffmpeg_cmd.extend(["-c:a", "copy", "-vn", str(seg_out)])
                    else:
                        ffmpeg_cmd.extend(["-vn", "-c:a", "libmp3lame" if out_ext == "mp3" else "aac", "-b:a", f"{req.audio_quality or 320}k", str(seg_out)])
                else:
                    if req.mode == "copy" and source_file.suffix.lower() == f".{out_ext}":
                        # Ultra-fast stream copy
                        ffmpeg_cmd.extend(["-c", "copy", str(seg_out)])
                    else:
                        # Frame accurate high quality H.264 & AAC
                        ffmpeg_cmd.extend(
                            [
                                "-c:v",
                                "libx264",
                                "-preset",
                                "veryfast",
                                "-crf",
                                "22",
                                "-c:a",
                                "aac",
                                "-b:a",
                                "192k",
                                "-movflags",
                                "+faststart",
                                str(seg_out),
                            ]
                        )

                subprocess.run(ffmpeg_cmd, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
                segment_files.append(seg_out)

            # Final output bundling (Merge or Zip or Single file)
            final_file: Path
            if len(segment_files) == 1:
                final_file = segment_files[0]
            elif req.output_action == "merge":
                # Concat all segments into a single file
                concat_list_file = job_temp / "concat_list.txt"
                with open(concat_list_file, "w", encoding="utf-8") as f:
                    for sf in segment_files:
                        f.write(f"file '{sf.absolute().as_posix()}'\n")

                merged_out = job_dir / f"{clean_title}_merged_clips.{out_ext}"
                concat_cmd = [
                    self.ffmpeg_path,
                    "-y",
                    "-f",
                    "concat",
                    "-safe",
                    "0",
                    "-i",
                    str(concat_list_file),
                    "-c",
                    "copy",
                    str(merged_out),
                ]
                subprocess.run(concat_cmd, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
                # Cleanup individual segment files to keep only merged
                for sf in segment_files:
                    sf.unlink(missing_ok=True)
                final_file = merged_out
            else:
                # Zip all clips together
                zip_out = job_dir / f"{clean_title}_clips.zip"
                with zipfile.ZipFile(zip_out, "w", zipfile.ZIP_DEFLATED) as z:
                    for sf in segment_files:
                        z.write(sf, arcname=sf.name)
                for sf in segment_files:
                    sf.unlink(missing_ok=True)
                final_file = zip_out

            file_size = final_file.stat().st_size
            file_name = final_file.name

            # Calculate total duration of clips
            total_clip_sec = sum(et - st for st, et, _ in parsed_segments)

            asyncio.run_coroutine_threadsafe(
                job_manager.update_job_status(
                    job_id=job_id,
                    status=JobStatus.COMPLETED,
                    stage_text="Segments trimmed & ready for download!",
                    file_name=file_name,
                    file_size=file_size,
                    download_url=f"/api/download/{job_id}/file",
                    title=f"{title} ({len(parsed_segments)} Clip{'s' if len(parsed_segments) > 1 else ''})",
                    thumbnail=thumbnail,
                    duration_str=format_seconds(total_clip_sec),
                ),
                loop,
            )
        except Exception as e:
            if not job_manager.is_cancelled(job_id):
                asyncio.run_coroutine_threadsafe(
                    job_manager.update_job_status(
                        job_id=job_id,
                        status=JobStatus.ERROR,
                        stage_text="Clip trimming failed",
                        error=str(e),
                    ),
                    loop,
                )

    async def update_ytdlp(self) -> Dict[str, Any]:
        """Updates yt-dlp to latest version."""
        loop = asyncio.get_event_loop()
        res = await loop.run_in_executor(
            None,
            lambda: subprocess.run(
                ["python", "-m", "pip", "install", "--upgrade", "yt-dlp"],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
            ),
        )
        return {
            "success": res.returncode == 0,
            "output": res.stdout or res.stderr,
            "current_version": yt_dlp.version.__version__,
        }


yt_service = YTService()
