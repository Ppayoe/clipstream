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

## 🌐 Deploying to Azure

ClipStream deploys to:
- **Backend** → Azure App Service (Docker container via ACR)
- **Frontend** → Azure Static Web Apps (CDN-backed static export)
- **CI/CD** → GitHub Actions (`.github/workflows/`)

### One-time Azure Setup

```bash
RESOURCE_GROUP="clipstream-rg"
LOCATION="eastus"                # or japaneast, westeurope, etc.
ACR_NAME="clipstreamacr"         # must be globally unique, lowercase
APP_SERVICE_PLAN="clipstream-plan"
BACKEND_APP="clipstream-backend"
STATIC_APP="clipstream-frontend"

az login
az group create --name $RESOURCE_GROUP --location $LOCATION
az acr create --name $ACR_NAME --resource-group $RESOURCE_GROUP --sku Basic --admin-enabled true
az appservice plan create --name $APP_SERVICE_PLAN --resource-group $RESOURCE_GROUP --is-linux --sku B2
az webapp create --name $BACKEND_APP --resource-group $RESOURCE_GROUP \
  --plan $APP_SERVICE_PLAN \
  --deployment-container-image-name $ACR_NAME.azurecr.io/clipstream-backend:latest
az webapp config set --name $BACKEND_APP --resource-group $RESOURCE_GROUP --web-sockets-enabled true
az webapp config appsettings set --name $BACKEND_APP --resource-group $RESOURCE_GROUP \
  --settings HOST=0.0.0.0 PORT=8000 FILE_TTL_MINUTES=60 WEBSITES_PORT=8000
az staticwebapp create --name $STATIC_APP --resource-group $RESOURCE_GROUP --location $LOCATION \
  --source https://github.com/YOUR_ORG/YOUR_REPO --branch main \
  --app-location "/frontend" --output-location "out" --login-with-github
```

### GitHub Secrets Required

| Secret | Value |
|---|---|
| `AZURE_CREDENTIALS` | Output of `az ad sp create-for-rbac --name clipstream-sp --role contributor --scopes /subscriptions/<sub-id>/resourceGroups/clipstream-rg --sdk-auth` |
| `ACR_LOGIN_SERVER` | `<clipstreamacr>.azurecr.io` |
| `ACR_USERNAME` | `az acr credential show --name clipstreamacr --query username -o tsv` |
| `ACR_PASSWORD` | `az acr credential show --name clipstreamacr --query passwords[0].value -o tsv` |
| `AZURE_WEBAPP_NAME` | `clipstream-backend` |
| `STATIC_WEB_APPS_API_TOKEN` | Azure Portal → Static Web App → Manage Deployment Token |
| `NEXT_PUBLIC_API_URL` | `https://clipstream-backend.azurewebsites.net` |
| `NEXT_PUBLIC_WS_URL` | `wss://clipstream-backend.azurewebsites.net` |

After secrets are set, push to `main` — GitHub Actions handles the rest.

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
