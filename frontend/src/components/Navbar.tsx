"use client";

import React, { useState, useEffect } from "react";
import {
  Scissors,
  Activity,
  RefreshCw,
  Layers,
  ShieldCheck,
  ExternalLink,
  Server,
  Settings,
  X,
  Check,
  AlertCircle,
  Key,
} from "lucide-react";
import { fetchHealth, updateYtDlp, getApiBase, setCustomBackendUrl, getCustomBackendUrl, getCookieStatus, CookieStatus } from "@/lib/api";
import { CookieManagerModal } from "@/components/CookieManagerModal";

interface NavbarProps {
  activeJobsCount: number;
  onOpenJobsModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeJobsCount, onOpenJobsModal }) => {
  const [health, setHealth] = useState<{ ytdlp_version: string; ffmpeg_available: boolean } | null>(null);
  const [cookieStatus, setCookieStatus] = useState<CookieStatus | null>(null);
  const [updating, setUpdating] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  // Backend settings modal
  const [showSettings, setShowSettings] = useState(false);
  const [showCookieModal, setShowCookieModal] = useState(false);
  const [backendUrlInput, setBackendUrlInput] = useState("");
  const [connStatus, setConnStatus] = useState<"checking" | "connected" | "disconnected">("checking");

  const checkStatus = () => {
    setConnStatus("checking");
    fetchHealth()
      .then((data) => {
        setHealth(data);
        setConnStatus("connected");
      })
      .catch(() => {
        setHealth(null);
        setConnStatus("disconnected");
      });

    getCookieStatus()
      .then(setCookieStatus)
      .catch(() => setCookieStatus(null));
  };

  useEffect(() => {
    const customUrl = getCustomBackendUrl();
    setBackendUrlInput(customUrl);
    checkStatus();

    // Auto-open settings modal on HTTPS when no backend URL is configured
    if (typeof window !== "undefined" && window.location.protocol === "https:" && !customUrl) {
      setShowSettings(true);
    }
  }, []);

  const handleUpdate = async () => {
    setUpdating(true);
    setUpdateMsg(null);
    try {
      const res = await updateYtDlp();
      setUpdateMsg(`Updated! v${res.current_version}`);
      checkStatus();
    } catch {
      setUpdateMsg("Update failed");
    } finally {
      setUpdating(false);
      setTimeout(() => setUpdateMsg(null), 4000);
    }
  };

  const handleSaveBackendUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomBackendUrl(backendUrlInput);
    checkStatus();
    setShowSettings(false);
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-white/[0.08] bg-[#07070d]/80 backdrop-blur-xl transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-tr from-violet-600 via-indigo-500 to-cyan-400 shadow-lg shadow-violet-500/25">
              <Scissors className="w-5 h-5 text-white transform -rotate-45" />
              <div className="absolute inset-0 rounded-xl bg-white/20 blur-[2px] pointer-events-none" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg tracking-tight bg-gradient-to-r from-white via-gray-100 to-gray-300 bg-clip-text text-transparent">
                  Clip<span className="text-violet-400">Stream</span>
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-violet-500/10 border border-violet-500/30 text-violet-300">
                  yt-dlp Pro
                </span>
              </div>
              <p className="text-[11px] text-gray-400 hidden sm:block">Precision Segment & Media Extractor</p>
            </div>
          </div>

          {/* Right Action Bar */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* YouTube Auth & Cookie Engine Badge */}
            <button
              onClick={() => setShowCookieModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-950/30 hover:bg-violet-900/40 border border-violet-500/30 text-xs text-violet-200 transition shadow-sm"
              title="YouTube Bot Bypass & Cookie Manager"
            >
              <Key className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">
                {cookieStatus?.valid ? "Auth Cookies: Active" : "YouTube: VisionOS 4K"}
              </span>
            </button>

            {/* Backend Connection Status Badge */}
            <button
              onClick={() => setShowSettings(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] text-xs text-gray-300 transition"
              title="Configure Backend Connection"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  connStatus === "connected"
                    ? "bg-emerald-400 animate-pulse"
                    : connStatus === "checking"
                    ? "bg-amber-400 animate-spin"
                    : "bg-rose-500"
                }`}
              />
              <span className="hidden sm:inline">
                {connStatus === "connected"
                  ? `API Ready (v${health?.ytdlp_version.slice(0, 10) || ""})`
                  : connStatus === "checking"
                  ? "Connecting..."
                  : "Backend Offline"}
              </span>
              <Settings className="w-3.5 h-3.5 text-gray-400" />
            </button>

            {/* Update Button */}
            <button
              onClick={handleUpdate}
              disabled={updating}
              title="Auto-update yt-dlp to newest extractors"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-gray-400 hover:text-white bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${updating ? "animate-spin text-cyan-400" : ""}`} />
              <span className="hidden sm:inline">{updating ? "Updating..." : updateMsg || "Sync Extractors"}</span>
            </button>

            {/* Job Queue Button */}
            <button
              onClick={onOpenJobsModal}
              className="relative flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium text-white bg-gradient-to-r from-violet-600/80 to-cyan-600/80 hover:from-violet-600 hover:to-cyan-600 border border-violet-400/30 transition shadow-lg shadow-violet-600/15"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Downloads</span>
              {activeJobsCount > 0 && (
                <span className="flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-cyan-400 text-[10px] font-bold text-gray-950 animate-bounce">
                  {activeJobsCount}
                </span>
              )}
            </button>

            {/* External Docs link */}
            <a
              href="https://github.com/yt-dlp/yt-dlp"
              target="_blank"
              rel="noreferrer"
              className="p-2 rounded-lg text-gray-400 hover:text-white bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] transition"
              title="yt-dlp Documentation"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                />
              </svg>
            </a>
          </div>
        </div>
      </header>

      {/* Backend Connection Modal */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="glass-panel w-full max-w-md rounded-3xl p-6 shadow-2xl border border-white/[0.1] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <Server className="w-5 h-5 text-violet-400" />
                <h3 className="text-base font-bold text-white">Backend API Connection</h3>
              </div>
              <button
                onClick={() => setShowSettings(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBackendUrl} className="space-y-4 text-xs">

              {/* Tunnel instructions for HTTPS/remote users */}
              {typeof window !== "undefined" && window.location.protocol === "https:" && (
                <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 space-y-2">
                  <div className="flex items-center gap-2 text-amber-300 font-semibold text-[11px]">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>You&apos;re on the hosted site — a public backend URL is required</span>
                  </div>
                  <p className="text-gray-400 text-[11px] leading-relaxed">
                    Run this on your PC to create a free HTTPS tunnel to your local backend:
                  </p>
                  <code className="block bg-black/50 rounded-lg px-3 py-2 text-[10px] text-cyan-300 font-mono break-all">
                    cloudflared.exe tunnel --url http://127.0.0.1:8000
                  </code>
                  <p className="text-gray-400 text-[11px]">
                    Then paste the <span className="text-cyan-400">https://…trycloudflare.com</span> URL below.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-gray-300 font-semibold mb-1">
                  FastAPI Backend Server URL
                </label>
                <input
                  type="text"
                  placeholder="http://localhost:8000 or https://api.yourdomain.com"
                  value={backendUrlInput}
                  onChange={(e) => setBackendUrlInput(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-black/50 border border-white/[0.1] text-white font-mono focus:outline-none focus:border-violet-500"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Active connection: <code className="text-cyan-400">{getApiBase()}</code>
                </p>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
                <span className="text-gray-300">Status:</span>
                <span
                  className={`font-semibold flex items-center gap-1.5 ${
                    connStatus === "connected" ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {connStatus === "connected" ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Connected & Healthy</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>Disconnected</span>
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setBackendUrlInput("");
                    setCustomBackendUrl("");
                    checkStatus();
                  }}
                  className="px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-gray-400 hover:text-white transition"
                >
                  Reset Default
                </button>
                <button
                  type="submit"
                  className="glow-btn flex-1 py-2.5 rounded-xl font-bold text-white text-center transition"
                >
                  Save & Reconnect
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* YouTube Auth & Cookie Manager Modal */}
      <CookieManagerModal
        isOpen={showCookieModal}
        onClose={() => {
          setShowCookieModal(false);
          checkStatus();
        }}
      />
    </>
  );
};
