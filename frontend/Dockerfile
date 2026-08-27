# ── Stage 1: Build ────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm ci

# Copy source
COPY . .

# Build Next.js static export
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# Build args for backend URLs (injected at build time)
ARG NEXT_PUBLIC_API_URL=""
ARG NEXT_PUBLIC_WS_URL=""
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_WS_URL=$NEXT_PUBLIC_WS_URL

RUN npm run build

# ── Stage 2: Serve with nginx ─────────────────────────────────────────────────
# Note: Azure Static Web Apps deploys from source (not this Dockerfile).
# This Dockerfile is only used if you want to run the frontend as a container
# (e.g. locally via docker-compose or on another platform).
FROM nginx:alpine AS runner

# Copy built static files to nginx web root
COPY --from=builder /app/out /usr/share/nginx/html

# Copy SPA routing config so direct URLs work
COPY staticwebapp.config.json /usr/share/nginx/html/

# nginx config for SPA: all routes fall back to index.html
RUN printf 'server {\n\
    listen 3000;\n\
    root /usr/share/nginx/html;\n\
    index index.html;\n\
    location / {\n\
        try_files $uri $uri/ /index.html;\n\
    }\n\
    # Security headers\n\
    add_header X-Frame-Options SAMEORIGIN;\n\
    add_header X-Content-Type-Options nosniff;\n\
    add_header X-XSS-Protection "1; mode=block";\n\
}\n' > /etc/nginx/conf.d/default.conf

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
