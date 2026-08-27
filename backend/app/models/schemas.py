from typing import List, Optional, Union, Dict, Any
from pydantic import BaseModel, Field
from datetime import datetime
from enum import Enum


class JobStatus(str, Enum):
    QUEUED = "queued"
    FETCHING_METADATA = "fetching_metadata"
    DOWNLOADING = "downloading"
    PROCESSING = "processing"
    COMPLETED = "completed"
    ERROR = "error"
    CANCELLED = "cancelled"


class VideoFormat(BaseModel):
    format_id: str
    ext: str
    resolution: Optional[str] = None
    width: Optional[int] = None
    height: Optional[int] = None
    fps: Optional[float] = None
    vcodec: Optional[str] = None
    acodec: Optional[str] = None
    filesize: Optional[int] = None
    filesize_str: Optional[str] = None
    format_note: Optional[str] = None
    tbr: Optional[float] = None
    vbr: Optional[float] = None
    abr: Optional[float] = None
    is_audio_only: bool = False
    is_video_only: bool = False
    is_combined: bool = False


class SubtitleTrack(BaseModel):
    lang: str
    name: str
    ext: Optional[str] = "vtt"
    is_auto: bool = False


class Chapter(BaseModel):
    title: str
    start_time: float
    end_time: float
    start_str: str
    end_str: str


class PlaylistEntry(BaseModel):
    id: str
    title: str
    duration: Optional[float] = None
    duration_str: Optional[str] = None
    thumbnail: Optional[str] = None
    url: str
    index: int


class MetadataRequest(BaseModel):
    url: str


class MetadataResponse(BaseModel):
    id: str
    url: str
    title: str
    duration: Optional[float] = 0
    duration_str: str = "00:00"
    thumbnail: Optional[str] = None
    thumbnails: List[str] = []
    uploader: Optional[str] = None
    channel: Optional[str] = None
    view_count: Optional[int] = None
    description: Optional[str] = None
    formats: List[VideoFormat] = []
    audio_formats: List[VideoFormat] = []
    subtitles: List[SubtitleTrack] = []
    chapters: List[Chapter] = []
    is_playlist: bool = False
    playlist_count: Optional[int] = 0
    playlist_entries: List[PlaylistEntry] = []
    webpage_url: Optional[str] = None
    extractor: Optional[str] = None


class DownloadRequest(BaseModel):
    url: str
    format_id: Optional[str] = "best"
    media_type: str = "video"  # "video" | "audio"
    audio_format: Optional[str] = "mp3"  # "mp3", "m4a", "wav", "flac", "opus", "aac"
    audio_quality: Optional[str] = "320"  # "320", "256", "192", "128"
    video_quality: Optional[str] = "best"  # "best", "2160p", "1440p", "1080p", "720p", "480p", "360p"
    embed_subs: bool = False
    sub_langs: List[str] = []
    write_subs: bool = False
    embed_thumbnail: bool = False
    embed_metadata: bool = True
    embed_chapters: bool = True
    sponsorblock: bool = False
    sponsorblock_categories: List[str] = ["sponsor", "selfpromo", "interaction"]
    rate_limit: Optional[str] = None
    proxy: Optional[str] = None
    playlist_items: Optional[str] = None
    custom_filename: Optional[str] = None
    session_id: Optional[str] = None


class ClipSegment(BaseModel):
    start: Union[float, str]
    end: Union[float, str]
    label: Optional[str] = None


class ClipDownloadRequest(BaseModel):
    url: str
    format_id: Optional[str] = "best"
    video_quality: Optional[str] = "best"
    segments: List[ClipSegment]
    mode: str = "reencode"  # "reencode" (frame accurate) | "copy" (keyframe fast stream copy)
    output_action: str = "merge"  # "merge" (single concatenated file) | "zip" (separate files in zip)
    output_format: Optional[str] = "mp4"  # "mp4", "mkv", "webm", "mp3", "wav", "m4a"
    audio_only: bool = False
    audio_format: Optional[str] = "mp3"
    audio_quality: Optional[str] = "320"
    embed_subs: bool = False
    embed_metadata: bool = True
    custom_filename: Optional[str] = None
    session_id: Optional[str] = None


class BatchDownloadItem(BaseModel):
    url: str
    media_type: str = "video"
    format_id: Optional[str] = "best"
    audio_format: Optional[str] = "mp3"
    audio_quality: Optional[str] = "320"
    video_quality: Optional[str] = "best"


class BatchDownloadRequest(BaseModel):
    items: List[BatchDownloadItem]
    session_id: Optional[str] = None


class JobProgress(BaseModel):
    percent: float = 0.0
    downloaded_bytes: int = 0
    total_bytes: int = 0
    downloaded_str: str = "0 MB"
    total_str: str = "0 MB"
    speed_bytes: float = 0.0
    speed_str: str = "0 KB/s"
    eta_seconds: Optional[int] = None
    eta_str: str = "--:--"
    stage_text: str = "Initializing..."


class JobInfo(BaseModel):
    job_id: str
    url: str
    title: Optional[str] = None
    thumbnail: Optional[str] = None
    duration_str: Optional[str] = None
    status: JobStatus = JobStatus.QUEUED
    progress: JobProgress = Field(default_factory=JobProgress)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    finished_at: Optional[datetime] = None
    error: Optional[str] = None
    file_name: Optional[str] = None
    file_size: Optional[int] = None
    file_size_str: Optional[str] = None
    download_url: Optional[str] = None
    is_clip: bool = False
    segments_count: int = 0
    mode: Optional[str] = None
    session_id: Optional[str] = None
