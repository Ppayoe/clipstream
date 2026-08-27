"use client";

import React, { useState, useMemo } from "react";
import { Layers, Film, Music, Download, Plus, Trash2, CheckCircle2, AlertTriangle, Video } from "lucide-react";
import { validateMediaUrl } from "@/lib/api";

interface BatchQueueProps {
  onStartBatchDownload: (
    items: { url: string; media_type?: "video" | "audio"; video_quality?: string; audio_format?: string }[]
  ) => void;
  loading: boolean;
}

export const BatchQueue: React.FC<BatchQueueProps> = ({
  onStartBatchDownload,
  loading,
}) => {
  const [rawUrls, setRawUrls] = useState<string>("");
  const [mediaType, setMediaType] = useState<"video" | "audio">("video");
  const [videoQuality, setVideoQuality] = useState<string>("1080p");
  const [audioFormat, setAudioFormat] = useState<string>("mp3");

  const { validUrls, invalidCount, ytCount, directCount, otherCount } = useMemo(() => {
    const lines = rawUrls
      .split("\n")
      .map((u) => u.trim())
      .filter((u) => u.length > 0);

    const validList: string[] = [];
    const seen = new Set<string>();
    let invalid = 0;
    let yt = 0;
    let direct = 0;
    let other = 0;

    for (const line of lines) {
      const v = validateMediaUrl(line);
      if (v.isValid) {
        if (!seen.has(line)) {
          seen.add(line);
          validList.push(line);
          if (v.provider === "youtube") yt++;
          else if (v.provider === "direct") direct++;
          else other++;
        }
      } else {
        invalid++;
      }
    }

    return {
      validUrls: validList,
      invalidCount: invalid,
      ytCount: yt,
      directCount: direct,
      otherCount: other,
    };
  }, [rawUrls]);

  const handleQueueBatch = () => {
    if (validUrls.length === 0) return;
    const items = validUrls.map((url) => ({
      url,
      media_type: mediaType,
      video_quality: videoQuality,
      audio_format: audioFormat,
    }));
    onStartBatchDownload(items);
    setRawUrls("");
  };

  return (
    <div className="glass-panel p-5 sm:p-6 rounded-2xl space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-violet-400" />
          <h3 className="text-sm sm:text-base font-bold text-white">Multi-URL Batch Downloader</h3>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-cyan-400 font-semibold">{validUrls.length} Valid URLs</span>
          {ytCount > 0 && (
            <span className="px-2 py-0.5 rounded bg-violet-500/10 text-violet-300 border border-violet-500/20 font-medium">
              {ytCount} YouTube
            </span>
          )}
          {invalidCount > 0 && (
            <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/20 font-medium">
              {invalidCount} Invalid Ignored
            </span>
          )}
        </div>
      </div>

      <p className="text-xs text-gray-400">
        Paste multiple video or audio links below (one URL per line). ClipStream will automatically clean duplicates, validate syntax, and process downloads in the background queue.
      </p>

      <textarea
        rows={6}
        value={rawUrls}
        onChange={(e) => setRawUrls(e.target.value)}
        placeholder="https://www.youtube.com/watch?v=aqz-KE-bpKQ&#10;https://www.youtube.com/watch?v=LXb3EKWsInQ&#10;https://vimeo.com/..."
        className="w-full p-3.5 rounded-xl bg-black/50 border border-white/[0.1] text-white text-xs font-mono focus:outline-none focus:border-violet-500 transition resize-y"
      />

      {/* Options Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMediaType("video")}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-medium border transition flex items-center justify-center gap-1.5 ${
              mediaType === "video"
                ? "bg-violet-600/20 border-violet-500 text-violet-300"
                : "bg-black/30 border-white/[0.06] text-gray-400"
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Video Files</span>
          </button>
          <button
            type="button"
            onClick={() => setMediaType("audio")}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-medium border transition flex items-center justify-center gap-1.5 ${
              mediaType === "audio"
                ? "bg-cyan-600/20 border-cyan-500 text-cyan-300"
                : "bg-black/30 border-white/[0.06] text-gray-400"
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            <span>Audio Files</span>
          </button>
        </div>

        <div>
          {mediaType === "video" ? (
            <select
              value={videoQuality}
              onChange={(e) => setVideoQuality(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/[0.08] text-white text-xs"
            >
              <option value="best">Best Available (Up to 4K)</option>
              <option value="1080p">1080p Full HD</option>
              <option value="720p">720p HD</option>
              <option value="480p">480p SD</option>
            </select>
          ) : (
            <select
              value={audioFormat}
              onChange={(e) => setAudioFormat(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/[0.08] text-white text-xs"
            >
              <option value="mp3">MP3 (320 kbps)</option>
              <option value="m4a">M4A / AAC</option>
              <option value="flac">FLAC Lossless</option>
            </select>
          )}
        </div>
      </div>

      <button
        onClick={handleQueueBatch}
        disabled={loading || validUrls.length === 0}
        className="glow-btn w-full py-3.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50 transition"
      >
        <Download className="w-4 h-4 text-cyan-300" />
        <span>Queue Batch of {validUrls.length} Downloads</span>
      </button>
    </div>
  );
};
