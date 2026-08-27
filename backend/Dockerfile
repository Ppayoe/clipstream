FROM python:3.12-slim

# Install system dependencies including ffmpeg, Node.js & curl
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    ca-certificates \
    curl \
    nodejs \
    npm \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy requirements and install python packages
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy package.json and install POT generator dependencies
COPY package.json .
RUN npm install --omit=dev

# Copy backend application source
COPY . .

# Create downloads and temp folders
RUN mkdir -p downloads temp

EXPOSE 8000

# Health check — Azure App Service uses this to detect readiness
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -f http://localhost:8000/api/ || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
