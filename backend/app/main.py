import os
import sys
import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .api.endpoints import router as api_router
from .services.job_manager import job_manager
from .services.storage_service import storage_service
from .config import HOST, PORT


def ensure_node_binary() -> str | None:
    import shutil
    node_cmd = shutil.which("node")
    if node_cmd:
        return node_cmd
    
    import platform
    if platform.system().lower() != "linux":
        return None

    node_dir = Path(__file__).parent.parent / "node_bin"
    extracted_nodes = list(node_dir.glob("node-v*/bin/node"))
    if extracted_nodes and extracted_nodes[0].exists():
        return str(extracted_nodes[0])

    try:
        print("[Startup] Downloading portable Node.js binary for Azure Linux container...")
        import urllib.request, tarfile, os
        node_dir.mkdir(parents=True, exist_ok=True)
        tar_path = node_dir / "node.tar.xz"
        url = "https://nodejs.org/dist/v20.18.0/node-v20.18.0-linux-x64.tar.xz"
        urllib.request.urlretrieve(url, tar_path)
        with tarfile.open(tar_path, "r:xz") as tar:
            tar.extractall(node_dir)
        if tar_path.exists():
            tar_path.unlink()
        extracted_nodes = list(node_dir.glob("node-v*/bin/node"))
        if extracted_nodes:
            os.chmod(extracted_nodes[0], 0o755)
            print(f"[Startup] Portable Node.js ready at: {extracted_nodes[0]}")
            return str(extracted_nodes[0])
    except Exception as e:
        print(f"[Startup] Node.js download notice: {e}")
    return None


def find_pot_server() -> Path | None:
    """Find pot_server.js in multiple candidate locations (handles Azure Oryx path extraction)."""
    candidates = [
        Path(__file__).parent.parent / "pot_server.js",       # local / relative
        Path("/home/site/wwwroot/pot_server.js"),              # Azure wwwroot
        Path("/tmp/pot_server.js"),                            # fallback
    ]
    # Also search any /tmp/8df.../pot_server.js (Azure Oryx extracted temp dir)
    for tmp_dir in sorted(Path("/tmp").glob("8df*/pot_server.js"), reverse=True):
        candidates.append(tmp_dir)
    for candidate in candidates:
        if candidate.exists():
            print(f"[Startup] Found pot_server.js at: {candidate}")
            return candidate
    return None


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize static-ffmpeg in background task to keep startup instantaneous
    async def _init_ffmpeg():
        try:
            loop = asyncio.get_running_loop()
            import static_ffmpeg
            await loop.run_in_executor(None, static_ffmpeg.add_paths)
            print("[Startup] static-ffmpeg paths initialized successfully.")
        except Exception as e:
            print(f"[Startup] static-ffmpeg notice: {e}")

    asyncio.create_task(_init_ffmpeg())

    # Launch PO Token server in background task to avoid blocking startup health check
    pot_process = None
    async def _start_pot_server():
        nonlocal pot_process
        try:
            loop = asyncio.get_running_loop()
            node_binary = await loop.run_in_executor(None, ensure_node_binary)
            pot_server_file = find_pot_server()
            if pot_server_file and node_binary:
                import subprocess
                pot_dir = pot_server_file.parent
                if not (pot_dir / "node_modules").exists():
                    print(f"[Startup] Installing POT provider npm deps in {pot_dir}...")
                    await loop.run_in_executor(
                        None,
                        lambda: subprocess.run(
                            [node_binary.replace("/bin/node", "/bin/npm"), "install", "--prefix", str(pot_dir), "youtube-po-token-generator"],
                            cwd=str(pot_dir), capture_output=True, timeout=120
                        )
                    )
                pot_process = subprocess.Popen(
                    [node_binary, str(pot_server_file)],
                    cwd=str(pot_dir),
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
                print(f"[Startup] PO Token Provider server launched via {node_binary} on http://127.0.0.1:4416.")
            else:
                print(f"[Startup] PO Token Provider skipped (node={node_binary}, pot_server={pot_server_file}).")
        except Exception as e:
            print(f"[Startup] PO Token Provider background notice: {e}")

    asyncio.create_task(_start_pot_server())

    # Launch background cleanup loop (runs every 10 minutes)
    cleanup_task = asyncio.create_task(storage_service.start_periodic_cleanup(interval_seconds=600))
    print("[Startup] Storage auto-cleanup background worker started.")

    # Launch Telegram Bot if TELEGRAM_BOT_TOKEN is set
    bot_app = None
    tg_token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    if tg_token:
        try:
            from .telegram_bot import create_bot_application
            bot_app = create_bot_application(tg_token)
            await bot_app.initialize()
            await bot_app.start()
            await bot_app.updater.start_polling()
            print("[Startup] 🤖 Telegram Bot started and polling for messages!")
        except Exception as e:
            print(f"[Startup] Telegram Bot startup warning: {e}")

    yield

    # Shutdown
    if bot_app:
        try:
            await bot_app.updater.stop()
            await bot_app.stop()
            await bot_app.shutdown()
        except Exception:
            pass
    if pot_process:
        try:
            pot_process.terminate()
        except Exception:
            pass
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


# Mount static frontend build if present
static_dir = Path(__file__).parent.parent / "static_site"
if static_dir.exists() and (static_dir / "index.html").exists():
    from fastapi.staticfiles import StaticFiles
    from fastapi.responses import FileResponse

    # Mount _next static assets
    if (static_dir / "_next").exists():
        app.mount("/_next", StaticFiles(directory=str(static_dir / "_next")), name="next_assets")

    # Serve root and catch-all for Next.js SPA
    @app.get("/")
    async def serve_root():
        return FileResponse(str(static_dir / "index.html"))

    @app.get("/{full_path:path}")
    async def serve_static_fallback(full_path: str):
        file_path = static_dir / full_path
        if file_path.exists() and file_path.is_file():
            return FileResponse(str(file_path))
        return FileResponse(str(static_dir / "index.html"))


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=HOST, port=PORT, reload=True)

