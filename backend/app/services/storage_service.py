import os
import time
import shutil
import asyncio
from pathlib import Path
from typing import Optional, List, Dict
from ..config import DOWNLOADS_DIR, TEMP_DIR, FILE_TTL_MINUTES


class StorageService:
    def __init__(self):
        self.downloads_dir = DOWNLOADS_DIR
        self.temp_dir = TEMP_DIR
        self._ensure_dirs()

    def _ensure_dirs(self):
        self.downloads_dir.mkdir(parents=True, exist_ok=True)
        self.temp_dir.mkdir(parents=True, exist_ok=True)

    def get_job_dir(self, job_id: str) -> Path:
        job_dir = self.downloads_dir / job_id
        job_dir.mkdir(parents=True, exist_ok=True)
        return job_dir

    def get_job_temp_dir(self, job_id: str) -> Path:
        job_temp = self.temp_dir / job_id
        job_temp.mkdir(parents=True, exist_ok=True)
        return job_temp

    def find_job_output_file(self, job_id: str) -> Optional[Path]:
        job_dir = self.downloads_dir / job_id
        if not job_dir.exists():
            return None
        files = [f for f in job_dir.iterdir() if f.is_file() and not f.name.endswith(".part") and not f.name.endswith(".ytdl")]
        if not files:
            return None
        # Return the newest or largest finished file
        files.sort(key=lambda x: x.stat().st_mtime, reverse=True)
        return files[0]

    def delete_job_files(self, job_id: str) -> bool:
        deleted = False
        job_dir = self.downloads_dir / job_id
        if job_dir.exists():
            shutil.rmtree(job_dir, ignore_errors=True)
            deleted = True
        job_temp = self.temp_dir / job_id
        if job_temp.exists():
            shutil.rmtree(job_temp, ignore_errors=True)
            deleted = True
        return deleted

    def cleanup_old_files(self, ttl_minutes: Optional[int] = None) -> int:
        ttl = (ttl_minutes or FILE_TTL_MINUTES) * 60
        now = time.time()
        deleted_count = 0

        for base_folder in [self.downloads_dir, self.temp_dir]:
            if not base_folder.exists():
                continue
            for item in base_folder.iterdir():
                try:
                    stat = item.stat()
                    if now - stat.st_mtime > ttl:
                        if item.is_dir():
                            shutil.rmtree(item, ignore_errors=True)
                        else:
                            item.unlink(missing_ok=True)
                        deleted_count += 1
                except Exception as e:
                    print(f"Error during cleanup of {item}: {e}")

        return deleted_count

    async def start_periodic_cleanup(self, interval_seconds: int = 600):
        while True:
            try:
                await asyncio.sleep(interval_seconds)
                deleted = self.cleanup_old_files()
                if deleted > 0:
                    print(f"[Auto-Cleanup] Removed {deleted} expired download files/folders.")
            except asyncio.CancelledError:
                break
            except Exception as e:
                print(f"[Auto-Cleanup] Error: {e}")


storage_service = StorageService()
