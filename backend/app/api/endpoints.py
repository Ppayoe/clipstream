import os
import mimetypes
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


@router.post("/download")
async def start_download(req: DownloadRequest, background_tasks: BackgroundTasks):
    """Initiates a standard video or audio download job."""
    if not req.url:
        raise HTTPException(status_code=400, detail="Media URL is required.")

    job = await job_manager.create_job(
        url=req.url,
        is_clip=False,
        mode=req.media_type,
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
        )
        job = await job_manager.create_job(
            url=item.url,
            is_clip=False,
            mode=item.media_type,
        )
        background_tasks.add_task(yt_service.execute_download, job.job_id, dl_req)
        job_ids.append(job.job_id)

    return {"job_ids": job_ids, "count": len(job_ids)}


@router.get("/jobs", response_model=List[JobInfo])
async def list_jobs():
    """Returns the list of all queued, active, and completed jobs."""
    return job_manager.list_jobs()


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
