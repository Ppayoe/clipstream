import {
  MetadataResponse,
  DownloadRequest,
  ClipDownloadRequest,
  JobInfo,
} from "@/types";

export function getApiBase(): string {
  if (typeof window !== "undefined") {
    const custom = localStorage.getItem("clipstream_backend_url");
    if (custom && custom.trim()) {
      return custom.trim().replace(/\/+$/, "");
    }
    if (process.env.NEXT_PUBLIC_API_URL) {
      return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
    }
    const host = window.location.hostname;
    // Local dev mode on localhost:3000 -> point to local FastAPI :8000
    if (host === "localhost" || host === "127.0.0.1") {
      if (window.location.port === "3000") {
        return `http://${host}:8000`;
      }
      return window.location.origin;
    }
    // When on Azure Static Web Apps without custom backend
    if (host.includes("azurestaticapps.net")) {
      return "https://clipstream-backend-26.azurewebsites.net";
    }
    // For custom domains, Cloudflare tunnels, VPS, and production servers: same origin!
    return window.location.origin;
  }
  return process.env.NEXT_PUBLIC_API_URL || "";
}

export function getWsBase(): string {
  if (typeof window !== "undefined") {
    const custom = localStorage.getItem("clipstream_backend_url");
    if (custom && custom.trim()) {
      const clean = custom.trim().replace(/\/+$/, "");
      return clean.replace(/^http/, "ws");
    }
    if (process.env.NEXT_PUBLIC_WS_URL) {
      return process.env.NEXT_PUBLIC_WS_URL.replace(/\/+$/, "");
    }
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      if (window.location.port === "3000") {
        return `ws://${host}:8000`;
      }
      return `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}`;
    }
    if (host.includes("azurestaticapps.net")) {
      return "wss://clipstream-backend-26.azurewebsites.net";
    }
    // For custom domains and tunnels: use current host WebSocket
    return `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}`;
  }
  return process.env.NEXT_PUBLIC_WS_URL || "";
}

export function setCustomBackendUrl(url: string) {
  if (typeof window !== "undefined") {
    if (url && url.trim()) {
      localStorage.setItem("clipstream_backend_url", url.trim());
    } else {
      localStorage.removeItem("clipstream_backend_url");
    }
  }
}

export function getCustomBackendUrl(): string {
  if (typeof window !== "undefined") {
    return localStorage.getItem("clipstream_backend_url") || "";
  }
  return "";
}

async function safeFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const base = getApiBase();
  const fullUrl = `${base}${path}`;
  try {
    const res = await fetch(fullUrl, options);
    return res;
  } catch (err: any) {
    if (err.name === "TypeError" && (err.message === "Failed to fetch" || err.message.includes("fetch"))) {
      const isRemote = typeof window !== "undefined" && window.location.protocol === "https:" && !getCustomBackendUrl();
      if (isRemote) {
        throw new Error(
          `Cannot reach backend. You are on the hosted site (HTTPS) — you need to set a public backend URL. ` +
          `Run: cloudflared.exe tunnel --url http://127.0.0.1:8000 on your PC, then click the ⚙ Settings button in the navbar and paste the https://*.trycloudflare.com URL.`
        );
      }
      throw new Error(
        `Cannot connect to backend at ${base}. Make sure the FastAPI server is running: python -m uvicorn app.main:app --port 8000`
      );
    }
    throw err;
  }
}

export async function fetchMetadata(url: string): Promise<MetadataResponse> {
  const res = await safeFetch("/api/metadata", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to fetch video metadata" }));
    throw new Error(err.detail || "Failed to fetch video metadata");
  }
  return res.json();
}

export function getSessionId(): string {
  if (typeof window !== "undefined") {
    let sid = localStorage.getItem("clipstream_session_id");
    if (!sid) {
      sid = "cs_" + Math.random().toString(36).substring(2, 11) + "_" + Date.now().toString(36);
      localStorage.setItem("clipstream_session_id", sid);
    }
    return sid;
  }
  return "default_session";
}

export function trackUserJobId(jobId: string) {
  if (typeof window !== "undefined" && jobId) {
    const current = getUserJobIds();
    if (!current.includes(jobId)) {
      localStorage.setItem("clipstream_user_job_ids", JSON.stringify([jobId, ...current].slice(0, 100)));
    }
  }
}

export function getUserJobIds(): string[] {
  if (typeof window !== "undefined") {
    try {
      return JSON.parse(localStorage.getItem("clipstream_user_job_ids") || "[]");
    } catch {
      return [];
    }
  }
  return [];
}

export async function startDownload(req: DownloadRequest): Promise<{ job_id: string; status: string }> {
  const payload = { ...req, session_id: req.session_id || getSessionId() };
  const res = await safeFetch("/api/download", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to start download" }));
    throw new Error(err.detail || "Failed to start download");
  }
  const data = await res.json();
  if (data.job_id) trackUserJobId(data.job_id);
  return data;
}

export async function startClipDownload(
  req: ClipDownloadRequest
): Promise<{ job_id: string; status: string; segments: number }> {
  const payload = { ...req, session_id: req.session_id || getSessionId() };
  const res = await safeFetch("/api/download/clip", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to start clip download" }));
    throw new Error(err.detail || "Failed to start clip download");
  }
  const data = await res.json();
  if (data.job_id) trackUserJobId(data.job_id);
  return data;
}

export async function startBatchDownload(
  items: { url: string; media_type?: "video" | "audio"; video_quality?: string; audio_format?: string }[]
): Promise<{ job_ids: string[]; count: number }> {
  const res = await safeFetch("/api/download/batch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items, session_id: getSessionId() }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to start batch download" }));
    throw new Error(err.detail || "Failed to start batch download");
  }
  const data = await res.json();
  if (Array.isArray(data.job_ids)) {
    data.job_ids.forEach((id: string) => trackUserJobId(id));
  }
  return data;
}

export async function fetchJobs(): Promise<JobInfo[]> {
  const sid = getSessionId();
  const res = await safeFetch(`/api/jobs?session_id=${encodeURIComponent(sid)}`);
  if (!res.ok) throw new Error("Failed to list jobs");
  return res.json();
}

export async function fetchJob(jobId: string): Promise<JobInfo> {
  const res = await safeFetch(`/api/jobs/${jobId}`);
  if (!res.ok) throw new Error("Failed to fetch job details");
  return res.json();
}

export async function cancelOrDeleteJob(jobId: string): Promise<{ status: string; job_id: string }> {
  const res = await safeFetch(`/api/jobs/${jobId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to cancel/delete job");
  return res.json();
}

export async function updateYtDlp(): Promise<{ success: boolean; output: string; current_version: string }> {
  const res = await safeFetch("/api/system/update-ytdlp", { method: "POST" });
  if (!res.ok) throw new Error("Failed to update yt-dlp");
  return res.json();
}

export async function fetchHealth(): Promise<{
  status: string;
  ytdlp_version: string;
  ffmpeg_available: boolean;
}> {
  const res = await safeFetch("/api/system/health");
  if (!res.ok) throw new Error("Failed to check health");
  return res.json();
}

export interface CookieStatus {
  cookies_configured: boolean;
  valid: boolean;
  message: string;
  has_auth_cookies: boolean;
  formats_count: number;
  entries_count: number;
  cookie_file?: string;
}

export async function getCookieStatus(): Promise<CookieStatus> {
  const res = await safeFetch("/api/system/cookies");
  if (!res.ok) throw new Error("Failed to fetch cookie status");
  return res.json();
}

export async function testCookies(cookies?: string): Promise<{
  configured: boolean;
  valid: boolean;
  message: string;
  has_auth_cookies: boolean;
  formats_count: number;
  entries_count?: number;
}> {
  const res = await safeFetch("/api/system/cookies/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cookies: cookies || "" }),
  });
  if (!res.ok) throw new Error("Failed to test cookies");
  return res.json();
}

export async function saveCookies(cookies: string): Promise<{
  status: string;
  message: string;
  valid: boolean;
  verification: string;
}> {
  const res = await safeFetch("/api/system/cookies", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cookies }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to save cookies" }));
    throw new Error(err.detail || "Failed to save cookies");
  }
  return res.json();
}

export async function deleteCookies(): Promise<{ status: string; message: string }> {
  const res = await safeFetch("/api/system/cookies", { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to remove cookies");
  return res.json();
}

export interface UrlValidationResult {
  isValid: boolean;
  provider: "youtube" | "vimeo" | "tiktok" | "bilibili" | "twitter" | "direct" | "generic" | "invalid";
  label: string;
  error?: string;
}

export function validateMediaUrl(url: string): UrlValidationResult {
  if (!url || !url.trim()) {
    return { isValid: false, provider: "invalid", label: "Empty URL", error: "Please enter a media URL" };
  }

  const trimmed = url.trim();

  // Basic scheme check
  if (!/^https?:\/\//i.test(trimmed)) {
    return {
      isValid: false,
      provider: "invalid",
      label: "Invalid Scheme",
      error: "URL must begin with http:// or https://",
    };
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();

    if (host.includes("youtube.com") || host.includes("youtu.be")) {
      return { isValid: true, provider: "youtube", label: "YouTube" };
    }
    if (host.includes("vimeo.com")) {
      return { isValid: true, provider: "vimeo", label: "Vimeo" };
    }
    if (host.includes("tiktok.com")) {
      return { isValid: true, provider: "tiktok", label: "TikTok" };
    }
    if (host.includes("bilibili.com")) {
      return { isValid: true, provider: "bilibili", label: "Bilibili" };
    }
    if (host.includes("twitter.com") || host.includes("x.com")) {
      return { isValid: true, provider: "twitter", label: "X (Twitter)" };
    }

    const path = parsed.pathname.toLowerCase();
    if (/\.(mp4|webm|mkv|mov|mp3|m4a|aac|flac|wav|ogg|m3u8)$/i.test(path)) {
      return { isValid: true, provider: "direct", label: "Direct Media File" };
    }

    return { isValid: true, provider: "generic", label: "Web Media Source" };
  } catch {
    return {
      isValid: false,
      provider: "invalid",
      label: "Malformed URL",
      error: "The provided text is not a valid URL format",
    };
  }
}

export function getDownloadUrl(jobId: string): string {
  const base = getApiBase();
  return `${base}/api/download/${jobId}/file`;
}

export function formatTimeSeconds(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return "00:00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  const mStr = m.toString().padStart(2, "0");
  const sStr = s.toString().padStart(2, "0");

  if (h > 0) {
    const hStr = h.toString().padStart(2, "0");
    return `${hStr}:${mStr}:${sStr}`;
  }
  return `${mStr}:${sStr}`;
}

export function formatTimePrecise(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return "00:00.00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 100);

  const mStr = m.toString().padStart(2, "0");
  const sStr = s.toString().padStart(2, "0");
  const msStr = ms.toString().padStart(2, "0");

  if (h > 0) {
    const hStr = h.toString().padStart(2, "0");
    return `${hStr}:${mStr}:${sStr}.${msStr}`;
  }
  return `${mStr}:${sStr}.${msStr}`;
}

export function parseTimeToSeconds(val: string): number {
  if (!val) return 0;
  val = val.trim();
  if (val.includes(":")) {
    const parts = val.split(":");
    if (parts.length === 3) {
      return parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2]);
    } else if (parts.length === 2) {
      return parseFloat(parts[0]) * 60 + parseFloat(parts[1]);
    }
  }
  return parseFloat(val) || 0;
}

// WebSocket connection for real-time progress
export class WebSocketClient {
  private ws: WebSocket | null = null;
  private listeners: ((event: { type: string; data: any }) => void)[] = [];
  private reconnectTimer: any = null;
  private isExplicitlyClosed = false;

  connect() {
    this.isExplicitlyClosed = false;
    try {
      const wsUrl = `${getWsBase()}/ws/jobs`;
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        console.log("[WS] Connected to live jobs feed at", wsUrl);
      };

      this.ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          this.listeners.forEach((fn) => fn(parsed));
        } catch (e) {
          console.error("[WS] Message parsing error:", e);
        }
      };

      this.ws.onclose = () => {
        if (!this.isExplicitlyClosed) {
          this.reconnectTimer = setTimeout(() => this.connect(), 3000);
        }
      };

      this.ws.onerror = (e) => {
        this.ws?.close();
      };
    } catch (e) {
      this.reconnectTimer = setTimeout(() => this.connect(), 3000);
    }
  }

  subscribe(callback: (event: { type: string; data: any }) => void) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((fn) => fn !== callback);
    };
  }

  disconnect() {
    this.isExplicitlyClosed = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

export const wsClient = new WebSocketClient();
