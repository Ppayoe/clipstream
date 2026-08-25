# ClipStream — Precision Video & Audio Clip Downloader

A full-stack web app that wraps **yt-dlp** to let users download video/audio from YouTube and 1000+ sites, with a standout feature: a **precise clip/segment downloader** with an interactive visual timeline scrubber.

![ClipStream Screenshot](https://clipstream-pro-downloader.netlify.app)

## ✨ Features

- 🎯 **Precision Clip Downloader** — Interactive dual-handle timeline scrubber to select exact start/end times
- 📥 **Full Video/Audio Download** — Best quality video (up to 4K) or audio (MP3/AAC/FLAC/OGG)
- 🎬 **Multi-Segment Queue** — Add multiple clips, merge into one file or export as ZIP
- ⚡ **Frame-Accurate Cutting** — FFmpeg re-encode or ultra-fast stream copy mode
- 📊 **Live Job Progress** — Real-time download progress via WebSocket
- 🧹 **Auto-Cleanup** — Downloaded files auto-delete after 60 minutes
- 🌐 **1000+ Sites Supported** — YouTube, Twitter/X, Instagram, TikTok, Vimeo, and more

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| **Backend** | Python · FastAPI · yt-dlp · FFmpeg (via static-ffmpeg) |
| **Frontend** | Next.js 16 · React 19 · TailwindCSS · Framer Motion |
| **Real-time** | WebSocket (FastAPI) |
| **Deployment** | Netlify (frontend) · Cloudflare Tunnel (backend) |

## 🚀 Getting Started

### Prerequisites
- Python 3.10+
- Node.js 18+

### Backend

```bash
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## 🌐 Deploying

### Frontend → Netlify
```bash
cd frontend
npm run build
netlify deploy --prod --dir=out --no-build
```

### Backend → Public (via Cloudflare Tunnel)
```bash
# Download cloudflared.exe from https://github.com/cloudflare/cloudflared/releases/latest
cloudflared.exe tunnel --url http://127.0.0.1:8000
# Paste the https://*.trycloudflare.com URL into the app's Backend Settings modal
```

## 📁 Project Structure

```
ytpro/
├── backend/
│   ├── app/
│   │   ├── api/endpoints.py      # REST API routes
│   │   ├── services/
│   │   │   ├── yt_service.py     # yt-dlp + FFmpeg engine
│   │   │   ├── job_manager.py    # Async job queue & WebSocket hub
│   │   │   └── storage_service.py # Temp file management
│   │   ├── models/schemas.py     # Pydantic models
│   │   ├── config.py
│   │   └── main.py
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── app/page.tsx          # Main page
│   │   ├── components/
│   │   │   ├── ClipDownloader.tsx  # ⭐ Interactive timeline scrubber
│   │   │   ├── FullDownloader.tsx
│   │   │   ├── HeroSection.tsx
│   │   │   ├── Navbar.tsx
│   │   │   ├── JobProgressTray.tsx
│   │   │   └── MetadataCard.tsx
│   │   └── lib/api.ts
│   ├── next.config.ts
│   └── netlify.toml
├── docker-compose.yml
└── nginx/nginx.conf
```

## 📄 License

MIT
