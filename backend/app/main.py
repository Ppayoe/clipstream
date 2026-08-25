import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import static_ffmpeg

from .api.endpoints import router as api_router
from .services.job_manager import job_manager
from .services.storage_service import storage_service
from .config import HOST, PORT


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    try:
        static_ffmpeg.add_paths()
        print("[Startup] static-ffmpeg paths initialized successfully.")
    except Exception as e:
        print(f"[Startup] static-ffmpeg warning: {e}")

    # Launch background cleanup loop (runs every 10 minutes)
    cleanup_task = asyncio.create_task(storage_service.start_periodic_cleanup(interval_seconds=600))
    print("[Startup] Storage auto-cleanup background worker started.")

    yield

    # Shutdown
    cleanup_task.cancel()
    try:
        await cleanup_task
    except asyncio.CancelledError:
        pass
    print("[Shutdown] Background tasks terminated cleanly.")


app = FastAPI(
    title="yt-dlp Pro Clip & Media Downloader API",
    description="Full-featured media downloader API with precise clip/segment cutting, audio extraction, and real-time WebSocket progress.",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount API routes
app.include_router(api_router, prefix="/api")


# Global WebSocket feed for all jobs
@app.websocket("/ws/jobs")
async def websocket_jobs_feed(websocket: WebSocket):
    await job_manager.register_websocket(websocket)
    try:
        while True:
            # Keep connection open and accept incoming ping/messages
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        job_manager.unregister_websocket(websocket)
    except Exception:
        job_manager.unregister_websocket(websocket)


# Specific job WebSocket feed
@app.websocket("/ws/jobs/{job_id}")
async def websocket_single_job_feed(websocket: WebSocket, job_id: str):
    await job_manager.register_websocket(websocket, job_id=job_id)
    try:
        while True:
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        job_manager.unregister_websocket(websocket, job_id=job_id)
    except Exception:
        job_manager.unregister_websocket(websocket, job_id=job_id)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=HOST, port=PORT, reload=True)
