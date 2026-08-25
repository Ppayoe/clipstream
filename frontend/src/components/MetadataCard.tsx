"use client";

import React, { useState } from "react";
import {
  Scissors,
  Film,
  Music,
  ListOrdered,
  Layers,
  Clock,
  User,
  Eye,
  ExternalLink,
  Sparkles,
} from "lucide-react";
import {
  MetadataResponse,
  DownloadRequest,
  ClipDownloadRequest,
} from "@/types";
import { ClipDownloader } from "./ClipDownloader";
import { FullDownloader } from "./FullDownloader";
import { PlaylistInspector } from "./PlaylistInspector";
import { BatchQueue } from "./BatchQueue";

interface MetadataCardProps {
  metadata: MetadataResponse;
  onStartDownload: (req: DownloadRequest) => void;
  onStartClipDownload: (req: ClipDownloadRequest) => void;
  onStartBatchDownload: (
    items: { url: string; media_type?: "video" | "audio"; video_quality?: string; audio_format?: string }[]
  ) => void;
  loading: boolean;
}

export const MetadataCard: React.FC<MetadataCardProps> = ({
  metadata,
  onStartDownload,
  onStartClipDownload,
  onStartBatchDownload,
  loading,
}) => {
  const [activeTab, setActiveTab] = useState<"clip" | "full" | "playlist" | "batch">("clip");

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Media Meta Header Glass Card */}
      <div className="glass-panel p-5 sm:p-6 rounded-3xl space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6">
          {/* Thumbnail */}
          {metadata.thumbnail ? (
            <div className="relative w-full sm:w-48 aspect-video rounded-2xl overflow-hidden bg-black shrink-0 border border-white/10 shadow-lg group">
              <img
                src={metadata.thumbnail}
                alt={metadata.title}
                className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
              />
              <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-md text-[11px] font-mono text-white">
                {metadata.duration_str}
              </div>
            </div>
          ) : null}

          {/* Details */}
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-violet-500/15 border border-violet-500/30 text-violet-300">
                {metadata.extractor || "Online Video"}
              </span>
              {metadata.is_playlist && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300">
                  Playlist ({metadata.playlist_count} videos)
                </span>
              )}
            </div>

            <h2 className="text-base sm:text-lg font-bold text-white leading-snug line-clamp-2">
              {metadata.title}
            </h2>

            <div className="flex flex-wrap items-center gap-4 text-xs text-gray-400">
              {metadata.uploader && (
                <span className="flex items-center gap-1.5 text-gray-300 font-medium">
                  <User className="w-3.5 h-3.5 text-violet-400" />
                  <span>{metadata.uploader}</span>
                </span>
              )}
              {metadata.duration_str && (
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{metadata.duration_str}</span>
                </span>
              )}
              {metadata.view_count !== undefined && metadata.view_count !== null && (
                <span className="flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-pink-400" />
                  <span>{metadata.view_count.toLocaleString()} views</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Tab Navigation Controls */}
        <div className="flex items-center gap-2 overflow-x-auto pt-3 border-t border-white/[0.06] no-scrollbar">
          {/* Clip Tab */}
          <button
            onClick={() => setActiveTab("clip")}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition shrink-0 ${
              activeTab === "clip"
                ? "bg-gradient-to-r from-violet-600 to-cyan-600 text-white shadow-lg shadow-violet-600/25"
                : "bg-white/[0.03] text-gray-300 hover:text-white border border-white/[0.06]"
            }`}
          >
            <Scissors className="w-4 h-4 text-cyan-200" />
            <span>⭐ Precise Clip Downloader</span>
          </button>

          {/* Full Media Tab */}
          <button
            onClick={() => setActiveTab("full")}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition shrink-0 ${
              activeTab === "full"
                ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-600/25"
                : "bg-white/[0.03] text-gray-300 hover:text-white border border-white/[0.06]"
            }`}
          >
            <Film className="w-4 h-4 text-violet-300" />
            <span>Full Video & Audio</span>
          </button>

          {/* Playlist Tab if playlist exists */}
          {metadata.is_playlist && (
            <button
              onClick={() => setActiveTab("playlist")}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition shrink-0 ${
                activeTab === "playlist"
                  ? "bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-lg shadow-cyan-600/25"
                  : "bg-white/[0.03] text-gray-300 hover:text-white border border-white/[0.06]"
              }`}
            >
              <ListOrdered className="w-4 h-4 text-cyan-300" />
              <span>Playlist Items ({metadata.playlist_count})</span>
            </button>
          )}

          {/* Batch Tab */}
          <button
            onClick={() => setActiveTab("batch")}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition shrink-0 ${
              activeTab === "batch"
                ? "bg-gradient-to-r from-pink-600 to-purple-600 text-white shadow-lg shadow-pink-600/25"
                : "bg-white/[0.03] text-gray-300 hover:text-white border border-white/[0.06]"
            }`}
          >
            <Layers className="w-4 h-4 text-pink-300" />
            <span>Multi-URL Batch</span>
          </button>
        </div>
      </div>

      {/* Tab Panels */}
      <div>
        {activeTab === "clip" && (
          <ClipDownloader
            metadata={metadata}
            onStartClipDownload={onStartClipDownload}
            loading={loading}
          />
        )}

        {activeTab === "full" && (
          <FullDownloader
            metadata={metadata}
            onStartDownload={onStartDownload}
            loading={loading}
          />
        )}

        {activeTab === "playlist" && (
          <PlaylistInspector
            metadata={metadata}
            onStartBatchDownload={onStartBatchDownload}
            loading={loading}
          />
        )}

        {activeTab === "batch" && (
          <BatchQueue
            onStartBatchDownload={onStartBatchDownload}
            loading={loading}
          />
        )}
      </div>
    </div>
  );
};
