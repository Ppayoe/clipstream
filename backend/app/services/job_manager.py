import asyncio
import json
import uuid
from typing import Dict, List, Set, Optional, Any
from fastapi import WebSocket
from datetime import datetime

from ..models.schemas import JobInfo, JobStatus, JobProgress
from .storage_service import storage_service


def format_bytes(bytes_num: Optional[int] = 0) -> str:
    if not bytes_num or bytes_num <= 0:
        return "0 B"
    units = ["B", "KB", "MB", "GB", "TB"]
    size = float(bytes_num)
    unit_idx = 0
    while size >= 1024.0 and unit_idx < len(units) - 1:
        size /= 1024.0
        unit_idx += 1
    return f"{size:.2f} {units[unit_idx]}"


def format_seconds(seconds: Optional[float]) -> str:
    if seconds is None or seconds < 0 or seconds > 86400 * 7:
        return "--:--"
    secs = int(seconds)
    hours = secs // 3600
    minutes = (secs % 3600) // 60
    rem_secs = secs % 60
    if hours > 0:
        return f"{hours:02d}:{minutes:02d}:{rem_secs:02d}"
    return f"{minutes:02d}:{rem_secs:02d}"




class JobManager:
    def __init__(self):
        self.jobs: Dict[str, JobInfo] = {}
        self.active_websockets: Set[WebSocket] = set()
        self.job_websockets: Dict[str, Set[WebSocket]] = {}
        self.cancelled_jobs: Set[str] = set()
        self.lock = asyncio.Lock()

    async def create_job(
        self,
        url: str,
        title: Optional[str] = None,
        thumbnail: Optional[str] = None,
        duration_str: Optional[str] = None,
        is_clip: bool = False,
        segments_count: int = 0,
        mode: Optional[str] = None,
        session_id: Optional[str] = None,
    ) -> JobInfo:
        job_id = str(uuid.uuid4())[:12]
        job = JobInfo(
            job_id=job_id,
            url=url,
            title=title or "Fetching details...",
            thumbnail=thumbnail,
            duration_str=duration_str,
            status=JobStatus.QUEUED,
            progress=JobProgress(stage_text="Queued in downloader..."),
            created_at=datetime.utcnow(),
            is_clip=is_clip,
            segments_count=segments_count,
            mode=mode,
            session_id=session_id,
        )
        async with self.lock:
            self.jobs[job_id] = job
        await self.broadcast_job_update(job)
        return job

    def get_job(self, job_id: str) -> Optional[JobInfo]:
        return self.jobs.get(job_id)

    def list_jobs(self, session_id: Optional[str] = None) -> List[JobInfo]:
        # Return sorted by newest created_at, filtered by session_id if provided
        all_jobs = list(self.jobs.values())
        if session_id:
            all_jobs = [j for j in all_jobs if j.session_id == session_id]
        return sorted(all_jobs, key=lambda j: j.created_at, reverse=True)

    def clear_jobs(self, session_id: Optional[str] = None):
        if session_id:
            to_del = [jid for jid, j in self.jobs.items() if j.session_id == session_id]
            for jid in to_del:
                del self.jobs[jid]
        else:
            self.jobs.clear()

    def is_cancelled(self, job_id: str) -> bool:
        return job_id in self.cancelled_jobs

    async def cancel_job(self, job_id: str) -> bool:
        job = self.get_job(job_id)
        if not job:
            return False
        self.cancelled_jobs.add(job_id)
        job.status = JobStatus.CANCELLED
        job.progress.stage_text = "Job cancelled by user"
        job.finished_at = datetime.utcnow()
        await self.broadcast_job_update(job)
        storage_service.delete_job_files(job_id)
        return True

    async def update_job_status(
        self,
        job_id: str,
        status: JobStatus,
        stage_text: Optional[str] = None,
        error: Optional[str] = None,
        file_name: Optional[str] = None,
        file_size: Optional[int] = None,
        download_url: Optional[str] = None,
        title: Optional[str] = None,
        thumbnail: Optional[str] = None,
        duration_str: Optional[str] = None,
    ):
        job = self.get_job(job_id)
        if not job or self.is_cancelled(job_id):
            return

        job.status = status
        if stage_text:
            job.progress.stage_text = stage_text
        if error:
            job.error = error
            job.finished_at = datetime.utcnow()
        if file_name:
            job.file_name = file_name
        if file_size is not None:
            job.file_size = file_size
            job.file_size_str = format_bytes(file_size)
        if download_url:
            job.download_url = download_url
        if title:
            job.title = title
        if thumbnail:
            job.thumbnail = thumbnail
        if duration_str:
            job.duration_str = duration_str

        if status in [JobStatus.COMPLETED, JobStatus.ERROR, JobStatus.CANCELLED]:
            job.finished_at = datetime.utcnow()
            if status == JobStatus.COMPLETED:
                job.progress.percent = 100.0

        await self.broadcast_job_update(job)

    async def update_job_progress(
        self,
        job_id: str,
        percent: float,
        downloaded_bytes: int = 0,
        total_bytes: int = 0,
        speed_bytes: float = 0.0,
        eta_seconds: Optional[int] = None,
        stage_text: Optional[str] = None,
    ):
        job = self.get_job(job_id)
        if not job or self.is_cancelled(job_id):
            return

        job.status = JobStatus.DOWNLOADING
        job.progress.percent = round(min(max(percent, 0.0), 100.0), 2)
        job.progress.downloaded_bytes = downloaded_bytes
        job.progress.total_bytes = total_bytes
        job.progress.downloaded_str = format_bytes(downloaded_bytes)
        job.progress.total_str = format_bytes(total_bytes) if total_bytes > 0 else "--"
        job.progress.speed_bytes = speed_bytes
        job.progress.speed_str = f"{format_bytes(int(speed_bytes))}/s" if speed_bytes > 0 else "0 KB/s"
        job.progress.eta_seconds = eta_seconds
        job.progress.eta_str = format_seconds(eta_seconds)
        if stage_text:
            job.progress.stage_text = stage_text

        await self.broadcast_job_update(job)

    # WebSocket connection management
    async def register_websocket(self, websocket: WebSocket, job_id: Optional[str] = None):
        await websocket.accept()
        if job_id:
            if job_id not in self.job_websockets:
                self.job_websockets[job_id] = set()
            self.job_websockets[job_id].add(websocket)
            # Send current state immediately
            job = self.get_job(job_id)
            if job:
                await websocket.send_text(json.dumps({"type": "job_update", "data": job.model_dump(mode="json")}))
        else:
            self.active_websockets.add(websocket)
            # Send all current jobs
            all_jobs = [j.model_dump(mode="json") for j in self.list_jobs()]
            await websocket.send_text(json.dumps({"type": "initial_jobs", "data": all_jobs}))

    def unregister_websocket(self, websocket: WebSocket, job_id: Optional[str] = None):
        if job_id and job_id in self.job_websockets:
            self.job_websockets[job_id].discard(websocket)
            if not self.job_websockets[job_id]:
                del self.job_websockets[job_id]
        else:
            self.active_websockets.discard(websocket)

    async def broadcast_job_update(self, job: JobInfo):
        payload = json.dumps({"type": "job_update", "data": job.model_dump(mode="json")})

        # Send to global listeners
        disconnected = set()
        for ws in self.active_websockets:
            try:
                await ws.send_text(payload)
            except Exception:
                disconnected.add(ws)
        for ws in disconnected:
            self.active_websockets.discard(ws)

        # Send to specific job listeners
        if job.job_id in self.job_websockets:
            job_disconnected = set()
            for ws in self.job_websockets[job.job_id]:
                try:
                    await ws.send_text(payload)
                except Exception:
                    job_disconnected.add(ws)
            for ws in job_disconnected:
                self.job_websockets[job.job_id].discard(ws)


job_manager = JobManager()
