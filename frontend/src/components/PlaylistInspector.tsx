"use client";

import React, { useState } from "react";
import { ListOrdered, CheckSquare, Square, Download, Film, Music, Check } from "lucide-react";
import { MetadataResponse } from "@/types";

interface PlaylistInspectorProps {
  metadata: MetadataResponse;
  onStartBatchDownload: (
    items: { url: string; media_type?: "video" | "audio"; video_quality?: string; audio_format?: string }[]
  ) => void;
  loading: boolean;
}

export const PlaylistInspector: React.FC<PlaylistInspectorProps> = ({
  metadata,
  onStartBatchDownload,
  loading,
}) => {
  const entries = metadata.playlist_entries || [];
  const [selectedIds, setSelectedIds] = useState<string[]>(entries.map((e) => e.id));
  const [mediaType, setMediaType] = useState<"video" | "audio">("video");
  const [videoQuality, setVideoQuality] = useState<string>("1080p");
  const [audioFormat, setAudioFormat] = useState<string>("mp3");

  const toggleSelectAll = () => {
    if (selectedIds.length === entries.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(entries.map((e) => e.id));
    }
  };

  const toggleEntry = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((i) => i !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleDownloadSelected = () => {
    const selectedEntries = entries.filter((e) => selectedIds.includes(e.id));
    const items = selectedEntries.map((e) => ({
      url: e.url,
      media_type: mediaType,
      video_quality: videoQuality,
      audio_format: audioFormat,
    }));
    onStartBatchDownload(items);
  };

  return (
    <div className="glass-panel p-5 rounded-2xl space-y-4 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.06]">
        <div>
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <ListOrdered className="w-4 h-4 text-violet-400" />
            <span>Playlist Detected: {entries.length} items</span>
          </h3>
          <p className="text-xs text-gray-400">Select which playlist videos you want to queue.</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleSelectAll}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-xs text-gray-300 hover:text-white border border-white/[0.08] transition"
          >
            {selectedIds.length === entries.length ? (
              <>
                <Square className="w-3.5 h-3.5 text-violet-400" />
                <span>Deselect All</span>
              </>
            ) : (
              <>
                <CheckSquare className="w-3.5 h-3.5 text-violet-400" />
                <span>Select All ({entries.length})</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Media Type & Quality selection */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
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
            <span>Audio Tracks</span>
          </button>
        </div>

        <div>
          {mediaType === "video" ? (
            <select
              value={videoQuality}
              onChange={(e) => setVideoQuality(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/[0.08] text-white text-xs"
            >
              <option value="best">Best Available (Auto)</option>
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
              <option value="wav">WAV Raw</option>
            </select>
          )}
        </div>
      </div>

      {/* Playlist entries list */}
      <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
        {entries.map((entry) => {
          const isChecked = selectedIds.includes(entry.id);
          return (
            <div
              key={entry.id}
              onClick={() => toggleEntry(entry.id)}
              className={`p-2.5 rounded-xl border transition flex items-center gap-3 cursor-pointer ${
                isChecked
                  ? "bg-violet-950/20 border-violet-500/40"
                  : "bg-white/[0.01] border-white/[0.04] opacity-60 hover:opacity-100"
              }`}
            >
              <div className="shrink-0">
                {isChecked ? (
                  <CheckSquare className="w-4 h-4 text-violet-400" />
                ) : (
                  <Square className="w-4 h-4 text-gray-500" />
                )}
              </div>

              <span className="text-xs font-mono text-gray-400 w-6">#{entry.index}</span>

              {entry.thumbnail && (
                <img
                  src={entry.thumbnail}
                  alt={entry.title}
                  className="w-14 h-9 object-cover rounded-md bg-black shrink-0"
                />
              )}

              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-white truncate">{entry.title}</p>
                <span className="text-[10px] text-gray-400">{entry.duration_str}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Batch Download Button */}
      <button
        onClick={handleDownloadSelected}
        disabled={loading || selectedIds.length === 0}
        className="glow-btn w-full py-3.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50 transition"
      >
        <Download className="w-4 h-4 text-cyan-300" />
        <span>Queue {selectedIds.length} Selected Playlist Items</span>
      </button>
    </div>
  );
};
