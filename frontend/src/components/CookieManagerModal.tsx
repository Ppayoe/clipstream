"use client";

import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  Key,
  Upload,
  Trash2,
  Play,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  HelpCircle,
  Sparkles,
  X,
  FileText,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { getCookieStatus, testCookies, saveCookies, deleteCookies, CookieStatus } from "@/lib/api";

interface CookieManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CookieManagerModal: React.FC<CookieManagerModalProps> = ({ isOpen, onClose }) => {
  const [status, setStatus] = useState<CookieStatus | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [testing, setTesting] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);

  const [cookieText, setCookieText] = useState<string>("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);
  const [showInstructions, setShowInstructions] = useState<boolean>(false);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const s = await getCookieStatus();
      setStatus(s);
    } catch {
      setStatus(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadStatus();
      setFeedback(null);
    }
  }, [isOpen]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setCookieText(content);
        setFeedback({ type: "info", text: `Loaded ${file.name} (${content.length} characters). Click "Test" or "Save".` });
      }
    };
    reader.readAsText(file);
  };

  const handleTestCookies = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const res = await testCookies(cookieText);
      if (res.valid) {
        setFeedback({
          type: "success",
          text: `Verified! ${res.formats_count} media streams accessible on YouTube. ${res.has_auth_cookies ? "Authenticated user session confirmed." : ""}`,
        });
      } else {
        setFeedback({
          type: "error",
          text: res.message || "Cookie verification failed. Please check format.",
        });
      }
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message || "Failed to run test verification." });
    } finally {
      setTesting(false);
    }
  };

  const handleSaveCookies = async () => {
    if (!cookieText.trim()) {
      setFeedback({ type: "error", text: "Please paste cookie contents or upload a cookies.txt file." });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await saveCookies(cookieText);
      setFeedback({ type: "success", text: `${res.message} ${res.verification}` });
      setCookieText("");
      await loadStatus();
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message || "Failed to save cookies." });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCookies = async () => {
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await deleteCookies();
      setFeedback({ type: "info", text: res.message });
      setCookieText("");
      await loadStatus();
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message || "Failed to remove cookies." });
    } finally {
      setDeleting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="glass-panel w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 shadow-2xl border border-white/[0.1] space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center text-violet-400">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                YouTube Authentication & Cookie Manager
              </h3>
              <p className="text-xs text-gray-400">Manage Netscape cookies & bot-bypass strategies</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/[0.06] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Engine Status */}
        <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">Active Engine Status</span>
            <button
              onClick={loadStatus}
              disabled={loading}
              className="flex items-center gap-1 text-[11px] text-gray-400 hover:text-cyan-300 transition"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin text-cyan-400" : ""}`} />
              <span>Refresh Status</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-black/40 border border-white/[0.05]">
            <div className="flex items-center gap-3">
              {status?.valid ? (
                <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
              ) : (
                <Sparkles className="w-6 h-6 text-cyan-400 shrink-0" />
              )}
              <div>
                <p className="text-xs font-semibold text-white">
                  {status?.cookies_configured
                    ? status.valid
                      ? "Custom Cookies Active & Authenticated"
                      : "Cookie Configured (Auto-Bypass Fallback Active)"
                    : "Zero-Bot VisionOS / TV Mode Active"}
                </p>
                <p className="text-[11px] text-gray-400">{status?.message || "Running YouTube Multi-Tier Extractor"}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs">
              {status?.cookies_configured && (
                <span className="px-2.5 py-1 rounded-lg bg-violet-500/10 text-violet-300 border border-violet-500/20 font-mono">
                  {status.entries_count} entries
                </span>
              )}
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                4K HDR Ready
              </span>
            </div>
          </div>
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`p-3.5 rounded-xl text-xs flex items-center gap-2.5 border ${
              feedback.type === "success"
                ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-200"
                : feedback.type === "error"
                ? "bg-rose-950/40 border-rose-500/40 text-rose-200"
                : "bg-cyan-950/40 border-cyan-500/40 text-cyan-200"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : feedback.type === "error" ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Paste or Upload Cookie Form */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-violet-400" />
              <span>Paste Netscape HTTP Cookies or Upload File</span>
            </label>

            <label className="cursor-pointer flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-cyan-300 transition">
              <Upload className="w-3.5 h-3.5" />
              <span>Choose cookies.txt</span>
              <input type="file" accept=".txt" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>

          <textarea
            rows={5}
            value={cookieText}
            onChange={(e) => setCookieText(e.target.value)}
            placeholder="# Netscape HTTP Cookie File&#10;.youtube.com&#9;TRUE&#9;/&#9;TRUE&#9;1793257592&#9;LOGIN_INFO&#9;...&#10;.youtube.com&#9;TRUE&#9;/&#9;TRUE&#9;1803312115&#9;PREF&#9;..."
            className="w-full p-3 rounded-xl bg-black/60 border border-white/[0.1] text-white text-xs font-mono focus:outline-none focus:border-violet-500 transition resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTestCookies}
                disabled={testing}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-gray-200 hover:text-white transition disabled:opacity-50"
              >
                {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" /> : <Play className="w-3.5 h-3.5 text-cyan-400" />}
                <span>{testing ? "Testing..." : "Test Cookies with YouTube"}</span>
              </button>

              {status?.cookies_configured && (
                <button
                  type="button"
                  onClick={handleDeleteCookies}
                  disabled={deleting}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-400 hover:text-rose-300 bg-rose-950/20 hover:bg-rose-950/40 border border-rose-500/20 transition disabled:opacity-50"
                >
                  {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" /> : <Trash2 className="w-3.5 h-3.5" />}
                  <span>Remove Cookies</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleSaveCookies}
              disabled={saving || !cookieText.trim()}
              className="glow-btn px-6 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-50 transition"
            >
              {saving ? "Saving..." : "Save & Activate Cookies"}
            </button>
          </div>
        </div>

        {/* Step by Step Guide Toggle */}
        <div className="pt-2 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={() => setShowInstructions(!showInstructions)}
            className="flex items-center gap-2 text-xs text-gray-400 hover:text-cyan-300 transition"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>How to export your YouTube cookies in 30 seconds</span>
          </button>

          {showInstructions && (
            <div className="mt-3 p-4 rounded-2xl bg-black/40 border border-white/[0.06] text-xs text-gray-300 space-y-2.5 leading-relaxed">
              <p className="font-semibold text-white">Recommended Method:</p>
              <ol className="list-decimal list-inside space-y-1.5 text-gray-300 pl-1">
                <li>
                  Install the open-source extension{" "}
                  <a
                    href="https://chromewebstore.google.com/detail/get-cookiestxt-locally/cclelndahbckbenkjhflpdbgdldlbecc"
                    target="_blank"
                    rel="noreferrer"
                    className="text-cyan-400 hover:underline inline-flex items-center gap-1 font-medium"
                  >
                    Get cookies.txt LOCALLY <ExternalLink className="w-3 h-3" />
                  </a>{" "}
                  (available for Chrome, Edge, Brave, and Firefox).
                </li>
                <li>Open YouTube and make sure you are signed in.</li>
                <li>Click the extension icon and select <strong>&ldquo;Export Netscape Cookies&rdquo;</strong>.</li>
                <li>Upload the generated <code className="text-violet-300">cookies.txt</code> file above or paste its content.</li>
              </ol>
              <p className="text-[11px] text-gray-400 italic pt-1">
                Note: ClipStream automatically bypasses bot checks for standard YouTube videos even without cookies. Custom cookies are only needed for age-restricted or private account playlists.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
