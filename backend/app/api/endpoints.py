import os
import mimetypes
from pathlib import Path
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, HTTPException, BackgroundTasks, WebSocket, WebSocketDisconnect, Response
from fastapi.responses import FileResponse, StreamingResponse

from ..models.schemas import (
    MetadataRequest,
    MetadataResponse,
    DownloadRequest,
    ClipDownloadRequest,
    BatchDownloadRequest,
    JobInfo,
    JobStatus,
)
from ..services.yt_service import yt_service
from ..services.job_manager import job_manager
from ..services.storage_service import storage_service

router = APIRouter()


@router.post("/metadata", response_model=MetadataResponse)
async def get_metadata(req: MetadataRequest):
    """Fetches media metadata, formats, subtitles, and playlist entries."""
    if not req.url or not req.url.strip():
        raise HTTPException(status_code=400, detail="A valid media URL is required.")
    try:
        data = await yt_service.extract_metadata(req.url.strip())
        return data
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/debug-extract")
async def debug_extract(url: str = "https://www.youtube.com/watch?v=aqz-KE-bpKQ"):
    """Diagnoses each extraction strategy step by step."""
    import yt_dlp
    results = {}
    base_opts = yt_service.get_base_ydl_opts()
    results["base_opts"] = {
        "cookiefile": base_opts.get("cookiefile"),
        "cookiefile_exists": os.path.exists(base_opts.get("cookiefile", "")),
        "cookiefile_size": os.path.getsize(base_opts.get("cookiefile", "")) if os.path.exists(base_opts.get("cookiefile", "")) else 0,
        "player_clients": base_opts.get("extractor_args", {}).get("youtube", {}).get("player_client"),
    }

    # Test 1: Base options
    try:
        with yt_dlp.YoutubeDL(base_opts) as ydl:
            inf = ydl.extract_info(url, download=False)
            results["test1_base"] = {"status": "SUCCESS", "title": inf.get("title"), "formats": len(inf.get("formats", []))}
    except Exception as e:
        results["test1_base"] = {"status": "FAILED", "error": str(e)}

    # Test 2: visionos with cookies
    try:
        t2_opts = dict(base_opts)
        t2_opts["extractor_args"] = {"youtube": {"player_client": ["visionos"], "player_skip": ["webpage", "configs"]}}
        with yt_dlp.YoutubeDL(t2_opts) as ydl:
            inf = ydl.extract_info(url, download=False)
            results["test2_visionos"] = {"status": "SUCCESS", "title": inf.get("title"), "formats": len(inf.get("formats", []))}
    except Exception as e:
        results["test2_visionos"] = {"status": "FAILED", "error": str(e)}

    # Test 3: android without cookies with android user-agent
    try:
        t3_opts = dict(base_opts)
        t3_opts.pop("cookiefile", None)
        t3_opts["http_headers"] = {"User-Agent": "com.google.android.youtube/19.29.37 (Linux; U; Android 14; US) gzip"}
        t3_opts["extractor_args"] = {"youtube": {"player_client": ["android"], "player_skip": ["webpage", "configs"]}}
        with yt_dlp.YoutubeDL(t3_opts) as ydl:
            inf = ydl.extract_info(url, download=False)
            results["test3_android_nocookies"] = {"status": "SUCCESS", "title": inf.get("title"), "formats": len(inf.get("formats", []))}
    except Exception as e:
        results["test3_android_nocookies"] = {"status": "FAILED", "error": str(e)}

    # Test 4: web with cookies
    try:
        t4_opts = dict(base_opts)
        t4_opts["extractor_args"] = {"youtube": {"player_client": ["web"]}}
        with yt_dlp.YoutubeDL(t4_opts) as ydl:
            inf = ydl.extract_info(url, download=False)
            results["test4_web"] = {"status": "SUCCESS", "title": inf.get("title"), "formats": len(inf.get("formats", []))}
    except Exception as e:
        results["test4_web"] = {"status": "FAILED", "error": str(e)}

    return results

    # Check wwwroot listing
    wwwroot_files = []
    try:
        wwwroot_files = os.listdir("/home/site/wwwroot")
    except Exception as e:
        wwwroot_files = [f"ERROR: {e}"]

    tmp_files = []
    try:
        tmp_files = os.listdir("/tmp")
    except Exception as e:
        tmp_files = [f"ERROR: {e}"]

    return {
        "file_states": file_states,
        "wwwroot_listing": wwwroot_files,
        "tmp_listing": tmp_files,
        "env_vars": {
            "YTDLP_COOKIES_PATH": os.environ.get("YTDLP_COOKIES_PATH", "NOT SET"),
            "YTDLP_COOKIES_CONTENT": "SET (length={})".format(len(os.environ.get("YTDLP_COOKIES_CONTENT", ""))) if os.environ.get("YTDLP_COOKIES_CONTENT") else "NOT SET",
            "COOKIES_FILE": os.environ.get("COOKIES_FILE", "NOT SET"),
        },
        "this_file": str(Path(__file__)),
    }


@router.post("/download")
async def start_download(req: DownloadRequest, background_tasks: BackgroundTasks):
    """Initiates a standard video or audio download job."""
    if not req.url:
        raise HTTPException(status_code=400, detail="Media URL is required.")

    job = await job_manager.create_job(
        url=req.url,
        is_clip=False,
        mode=req.media_type,
        session_id=req.session_id,
    )

    background_tasks.add_task(yt_service.execute_download, job.job_id, req)
    return {"job_id": job.job_id, "status": job.status}


@router.post("/download/clip")
async def start_clip_download(req: ClipDownloadRequest, background_tasks: BackgroundTasks):
    """Initiates a precise clip/segment download with single or multi-segment support."""
    if not req.url:
        raise HTTPException(status_code=400, detail="Media URL is required.")
    if not req.segments or len(req.segments) == 0:
        raise HTTPException(status_code=400, detail="At least one segment (start and end time) must be specified.")

    job = await job_manager.create_job(
        url=req.url,
        is_clip=True,
        segments_count=len(req.segments),
        mode=f"{req.mode}_{req.output_action}",
        session_id=req.session_id,
    )

    background_tasks.add_task(yt_service.execute_clip_download, job.job_id, req)
    return {"job_id": job.job_id, "status": job.status, "segments": len(req.segments)}


@router.post("/download/batch")
async def start_batch_download(req: BatchDownloadRequest, background_tasks: BackgroundTasks):
    """Initiates multiple downloads from a batch list."""
    if not req.items:
        raise HTTPException(status_code=400, detail="No items provided in batch.")

    job_ids = []
    for item in req.items:
        dl_req = DownloadRequest(
            url=item.url,
            media_type=item.media_type,
            format_id=item.format_id or "best",
            audio_format=item.audio_format or "mp3",
            audio_quality=item.audio_quality or "320",
            video_quality=item.video_quality or "best",
            session_id=req.session_id,
        )
        job = await job_manager.create_job(
            url=item.url,
            is_clip=False,
            mode=item.media_type,
            session_id=req.session_id,
        )
        background_tasks.add_task(yt_service.execute_download, job.job_id, dl_req)
        job_ids.append(job.job_id)

    return {"job_ids": job_ids, "count": len(job_ids)}


@router.get("/jobs", response_model=List[JobInfo])
async def list_jobs(session_id: Optional[str] = None):
    """Returns the list of jobs, optionally filtered by user session_id."""
    return job_manager.list_jobs(session_id=session_id)


@router.delete("/jobs")
async def clear_all_jobs(session_id: Optional[str] = None):
    """Clears completed/stale jobs for the session or globally."""
    job_manager.clear_jobs(session_id=session_id)
    return {"status": "cleared", "session_id": session_id}


@router.get("/jobs/{job_id}", response_model=JobInfo)
async def get_job(job_id: str):
    """Returns status and progress for a single job."""
    job = job_manager.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    return job


@router.delete("/jobs/{job_id}")
async def cancel_or_delete_job(job_id: str):
    """Cancels an ongoing job or removes completed job files."""
    job = job_manager.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")

    if job.status in [JobStatus.QUEUED, JobStatus.DOWNLOADING, JobStatus.PROCESSING]:
        await job_manager.cancel_job(job_id)
        return {"status": "cancelled", "job_id": job_id}
    else:
        storage_service.delete_job_files(job_id)
        return {"status": "deleted", "job_id": job_id}


@router.get("/download/{job_id}/file")
async def download_file(job_id: str):
    """Streams the completed downloaded or clipped file to the browser."""
    job = job_manager.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")

    if job.status != JobStatus.COMPLETED:
        raise HTTPException(status_code=400, detail="Job is not yet completed.")

    file_path = storage_service.find_job_output_file(job_id)
    if not file_path or not file_path.exists():
        raise HTTPException(status_code=404, detail="Downloaded file was not found or has expired.")

    mime_type, _ = mimetypes.guess_type(str(file_path))
    if not mime_type:
        mime_type = "application/octet-stream"

    return FileResponse(
        path=str(file_path),
        filename=file_path.name,
        media_type=mime_type,
        headers={
            "Content-Disposition": f'attachment; filename="{file_path.name}"',
            "Access-Control-Expose-Headers": "Content-Disposition",
        },
    )


from pydantic import BaseModel

class CookiePayload(BaseModel):
    cookies: str

class CookieTestPayload(BaseModel):
    cookies: Optional[str] = None

@router.get("/system/cookies")
async def get_cookie_status():
    """Checks detailed status and validity of currently configured cookies."""
    diag = yt_service.test_cookies_validity()
    cookie_file = yt_service.get_cookie_file()
    entries_count = 0
    if cookie_file and os.path.exists(cookie_file):
        try:
            with open(cookie_file, "r", encoding="utf-8", errors="ignore") as f:
                entries_count = len([line for line in f.read().splitlines() if line.strip() and not line.startswith("#")])
        except Exception:
            pass

    return {
        "cookies_configured": bool(cookie_file),
        "valid": diag.get("valid", False),
        "message": diag.get("message", "No cookies loaded"),
        "has_auth_cookies": diag.get("has_auth_cookies", False),
        "formats_count": diag.get("formats_count", 0),
        "entries_count": entries_count,
        "cookie_file": cookie_file,
    }

@router.post("/system/cookies/test")
async def test_cookies(payload: CookieTestPayload):
    """Tests provided or active cookies against YouTube to verify authentication."""
    import tempfile
    if payload.cookies and payload.cookies.strip():
        # Test the newly submitted cookies in a temporary file
        raw_text = payload.cookies.strip()
        lines = raw_text.splitlines()
        clean_lines = ["# Netscape HTTP Cookie File"]
        for line in lines:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split("\t")
            if len(parts) >= 7:
                clean_lines.append("\t".join(parts[:7]))
            else:
                import re
                parts = re.split(r"\s+", line)
                if len(parts) >= 7:
                    clean_lines.append("\t".join(parts[:7]))

        with tempfile.NamedTemporaryFile("w", delete=False, suffix=".txt", encoding="utf-8") as tf:
            tf.write("\n".join(clean_lines) + "\n")
            temp_path = tf.name

        try:
            result = yt_service.test_cookies_validity(temp_path)
            result["entries_count"] = len(clean_lines) - 1
            return result
        finally:
            try:
                os.remove(temp_path)
            except Exception:
                pass

    # Otherwise test current system cookies
    return yt_service.test_cookies_validity()

@router.post("/system/cookies")
async def set_cookies(payload: CookiePayload):
    """Saves custom YouTube cookies.txt content and validates them."""
    import re
    if not payload.cookies or not payload.cookies.strip():
        raise HTTPException(status_code=400, detail="Cookie content cannot be empty.")
    try:
        raw_text = payload.cookies.strip()
        lines = raw_text.splitlines()
        clean_lines = ["# Netscape HTTP Cookie File"]
        for line in lines:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split("\t")
            if len(parts) >= 7:
                clean_lines.append("\t".join(parts[:7]))
            else:
                parts = re.split(r"\s+", line)
                if len(parts) >= 7:
                    clean_lines.append("\t".join(parts[:7]))

        formatted_content = "\n".join(clean_lines) + "\n"

        target_paths = [
            "/home/site/wwwroot/cookies.txt",
            "/tmp/cookies.txt",
            "cookies.txt",
            str(Path(__file__).parent.parent.parent / "cookies.txt"),
        ]
        written = []
        for p in target_paths:
            try:
                os.makedirs(os.path.dirname(os.path.abspath(p)), exist_ok=True)
                with open(p, "w", encoding="utf-8") as f:
                    f.write(formatted_content)
                written.append(p)
            except Exception:
                pass

        diag = yt_service.test_cookies_validity()
        return {
            "status": "success",
            "message": f"Saved {len(clean_lines)-1} cookie entries.",
            "written_locations": len(written),
            "valid": diag.get("valid", True),
            "verification": diag.get("message", "Ready"),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save cookies: {str(e)}")

@router.delete("/system/cookies")
async def delete_cookies():
    """Removes configured cookies."""
    target_paths = [
        "/home/site/wwwroot/cookies.txt",
        "/tmp/cookies.txt",
        "cookies.txt",
        str(Path(__file__).parent.parent.parent / "cookies.txt"),
    ]
    for p in target_paths:
        if os.path.exists(p):
            try:
                os.remove(p)
            except Exception:
                pass
    return {"status": "success", "message": "Cookies removed. System operating in default VisionOS/TV high-speed mode."}

@router.post("/system/update-ytdlp")
async def update_ytdlp():
    """Triggers an update for the yt-dlp library."""
    res = await yt_service.update_ytdlp()
    return res

@router.get("/system/health")
async def system_health():
    """System health check and dependency versions."""
    import yt_dlp
    return {
        "status": "healthy",
        "ytdlp_version": yt_dlp.version.__version__,
        "ffmpeg_available": bool(yt_service.ffmpeg_path),
        "ffmpeg_path": yt_service.ffmpeg_path,
        "ffprobe_path": yt_service.ffprobe_path,
    }
