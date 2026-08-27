"use client";

import React, { useState } from "react";
import { Search, Clipboard, Sparkles, ArrowRight, Loader2, PlayCircle, Film, Scissors, Layers, Check, AlertCircle, Video, Music } from "lucide-react";
import { validateMediaUrl } from "@/lib/api";

interface HeroSectionProps {
  url: string;
  setUrl: (url: string) => void;
  onFetchMetadata: (targetUrl?: string) => void;
  loading: boolean;
  onSelectBatchMode: () => void;
}

const SAMPLE_VIDEOS = [
  {
    title: "Big Buck Bunny (4K)",
    url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
    badge: "YouTube 4K",
  },
  {
    title: "Costa Rica 60fps (HDR)",
    url: "https://www.youtube.com/watch?v=LXb3EKWsInQ",
    badge: "YouTube 4K HDR",
  },
  {
    title: "Tears of Steel",
    url: "https://www.youtube.com/watch?v=R6MlUcmOul8",
    badge: "YouTube 4K Sci-Fi",
  },
];

export const HeroSection: React.FC<HeroSectionProps> = ({
  url,
  setUrl,
  onFetchMetadata,
  loading,
  onSelectBatchMode,
}) => {
  const [pasted, setPasted] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);

  const validation = url.trim() ? validateMediaUrl(url.trim()) : null;

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text);
        setPasted(true);
        setTimeout(() => setPasted(false), 2000);
        
        const val = validateMediaUrl(text.trim());
        if (val.isValid) {
          setClientError(null);
          onFetchMetadata(text.trim());
        } else {
          setClientError(val.error || "Please enter a valid video URL.");
        }
      }
    } catch {
      // Fallback
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    const val = validateMediaUrl(url.trim());
    if (!val.isValid) {
      setClientError(val.error || "Please enter a valid HTTP/HTTPS video URL.");
      return;
    }

    setClientError(null);
    onFetchMetadata(url.trim());
  };

  const handleUrlChange = (val: string) => {
    setUrl(val);
    if (clientError) setClientError(null);
  };

  return (
    <section className="relative pt-12 pb-8 sm:pt-16 sm:pb-12 text-center overflow-hidden">
      {/* Background neon glows */}
      <div className="bg-glow-violet -top-20 left-1/4 -translate-x-1/2 opacity-70" />
      <div className="bg-glow-cyan -top-20 right-1/4 translate-x-1/2 opacity-60" />

      <div className="max-w-4xl mx-auto px-4 relative z-10">
        {/* Floating pill badge */}
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-violet-500/10 border border-violet-500/25 text-violet-300 text-xs font-medium mb-6 shadow-lg shadow-violet-500/10 animate-fade-in">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          <span>Next-Gen Media Trimmer & Downloader</span>
          <span className="w-1 h-1 rounded-full bg-violet-400" />
          <span className="text-cyan-300">yt-dlp + FFmpeg Native</span>
        </div>

        {/* Headline */}
        <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-white mb-6 leading-tight">
          Download & <span className="gradient-text">Clip Any Video</span>
          <br className="hidden sm:inline" /> With Precision Timing
        </h1>

        {/* Subtitle */}
        <p className="text-base sm:text-lg text-gray-300 max-w-2xl mx-auto mb-10 leading-relaxed font-normal">
          Trim exact segments <span className="text-violet-300 font-medium">(e.g. 0:10 – 0:45)</span> without downloading gigabytes of raw video. Powered by lossless stream extraction, frame-accurate re-encoding, and high-bitrate audio extraction.
        </p>

        {/* Main URL Input Box */}
        <form onSubmit={handleSubmit} className="max-w-3xl mx-auto mb-3">
          <div className="relative group p-1.5 rounded-2xl glass-panel focus-within:border-violet-500/50 focus-within:shadow-2xl focus-within:shadow-violet-500/20 transition-all duration-300">
            <div className="flex items-center gap-2 pl-3 pr-1 py-1">
              <Search className="w-5 h-5 text-gray-400 shrink-0 group-focus-within:text-violet-400 transition" />
              
              <input
                type="text"
                placeholder="Paste YouTube, Vimeo, Twitter, TikTok, or video URL..."
                value={url}
                onChange={(e) => handleUrlChange(e.target.value)}
                className="w-full bg-transparent text-white placeholder-gray-500 text-sm sm:text-base focus:outline-none px-2 py-2"
              />

              {/* Detected Provider Tag */}
              {validation && validation.isValid && (
                <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 text-[11px] font-medium shrink-0">
                  <Video className="w-3 h-3" />
                  <span>{validation.label}</span>
                </span>
              )}

              {/* Paste button */}
              <button
                type="button"
                onClick={handlePaste}
                className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-gray-300 hover:text-white bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] transition shrink-0"
                title="Paste from clipboard"
              >
                {pasted ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Clipboard className="w-3.5 h-3.5 text-cyan-400" />}
                <span>{pasted ? "Pasted!" : "Paste"}</span>
              </button>

              {/* Fetch / Submit Button */}
              <button
                type="submit"
                disabled={loading || !url.trim()}
                className="glow-btn flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white disabled:opacity-50 disabled:pointer-events-none shrink-0 shadow-lg shadow-violet-600/30"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Analyzing...</span>
                  </>
                ) : (
                  <>
                    <span>Inspect</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Client-side Validation Warning */}
        {clientError && (
          <div className="max-w-3xl mx-auto mb-4 p-2.5 rounded-xl bg-amber-950/30 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-center gap-2 animate-fade-in">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{clientError}</span>
          </div>
        )}

        {/* Feature quick badges & Demo URLs */}
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-xs text-gray-400 mt-2">
          <span className="text-gray-500 mr-1 font-medium">Try Sample Video:</span>
          {SAMPLE_VIDEOS.map((sample) => (
            <button
              key={sample.title}
              onClick={() => {
                setUrl(sample.url);
                setClientError(null);
                onFetchMetadata(sample.url);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] hover:border-violet-500/30 text-gray-300 hover:text-white transition"
            >
              <PlayCircle className="w-3.5 h-3.5 text-violet-400" />
              <span>{sample.title}</span>
              <span className="text-[10px] px-1 py-0.2 rounded bg-cyan-500/10 text-cyan-300">{sample.badge}</span>
            </button>
          ))}
          
          <button
            onClick={onSelectBatchMode}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600/15 hover:bg-violet-600/25 border border-violet-500/30 text-violet-300 hover:text-violet-200 transition font-medium"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Multi-URL Batch Mode</span>
          </button>
        </div>
      </div>
    </section>
  );
};
