"use client";

import React, { useState } from "react";
import {
  Download,
  Film,
  Music,
  SlidersHorizontal,
  Subtitles,
  ShieldCheck,
  Zap,
  Sparkles,
  ChevronDown,
  ChevronUp,
  FileAudio,
  Check,
  Info,
} from "lucide-react";
import { MetadataResponse, DownloadRequest, VideoFormat } from "@/types";

interface FullDownloaderProps {
  metadata: MetadataResponse;
  onStartDownload: (req: DownloadRequest) => void;
  loading: boolean;
}

export const FullDownloader: React.FC<FullDownloaderProps> = ({
  metadata,
  onStartDownload,
  loading,
}) => {
  const [tab, setTab] = useState<"video" | "audio">("video");

  // Video settings
  const [videoQuality, setVideoQuality] = useState<string>("best");
  const [selectedFormatId, setSelectedFormatId] = useState<string>("best");

  // Audio settings
  const [audioFormat, setAudioFormat] = useState<string>("mp3");
  const [audioQuality, setAudioQuality] = useState<string>("320");

  // Subtitles
  const [embedSubs, setEmbedSubs] = useState<boolean>(false);
  const [selectedSubs, setSelectedSubs] = useState<string[]>([]);

  // Advanced toggles
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [sponsorblock, setSponsorblock] = useState<boolean>(false);
  const [embedThumbnail, setEmbedThumbnail] = useState<boolean>(true);
  const [embedMetadata, setEmbedMetadata] = useState<boolean>(true);
  const [embedChapters, setEmbedChapters] = useState<boolean>(true);
  const [rateLimit, setRateLimit] = useState<string>("");
  const [proxy, setProxy] = useState<string>("");

  const toggleSub = (lang: string) => {
    if (selectedSubs.includes(lang)) {
      setSelectedSubs(selectedSubs.filter((l) => l !== lang));
    } else {
      setSelectedSubs([...selectedSubs, lang]);
    }
  };

  const handleDownload = () => {
    const req: DownloadRequest = {
      url: metadata.url,
      format_id: selectedFormatId,
      media_type: tab,
      video_quality: videoQuality,
      audio_format: audioFormat,
      audio_quality: audioQuality,
      embed_subs: embedSubs && selectedSubs.length > 0,
      sub_langs: selectedSubs,
      write_subs: !embedSubs && selectedSubs.length > 0,
      embed_thumbnail: embedThumbnail,
      embed_metadata: embedMetadata,
      embed_chapters: embedChapters,
      sponsorblock: sponsorblock,
      rate_limit: rateLimit ? `${rateLimit}M` : undefined,
      proxy: proxy.trim() || undefined,
    };
    onStartDownload(req);
  };

  // Preset video resolutions
  const qualityPresets = [
    { label: "Best Quality", value: "best", desc: "Auto-select highest resolution available" },
    { label: "4K UHD (2160p)", value: "2160p", desc: "3840x2160 • Ultra High Definition" },
    { label: "1440p QHD", value: "1440p", desc: "2560x1440 • 2K Resolution" },
    { label: "1080p FHD", value: "1080p", desc: "1920x1080 • Standard High Definition" },
    { label: "720p HD", value: "720p", desc: "1280x720 • Fast download" },
    { label: "480p SD", value: "480p", desc: "854x480 • Mobile optimized" },
  ];

  // Preset audio formats
  const audioPresets = [
    { format: "mp3", label: "MP3 (Universal)", desc: "Widely compatible audio stream" },
    { format: "m4a", label: "M4A / AAC (Apple)", desc: "High efficiency audio codec" },
    { format: "flac", label: "FLAC (Lossless)", desc: "Pure studio master quality" },
    { format: "wav", label: "WAV (Uncompressed)", desc: "Raw waveform audio" },
    { format: "opus", label: "OPUS (Modern)", desc: "Superior compression at lower bitrates" },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Tab Switcher: Video vs Audio */}
      <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-black/40 border border-white/[0.08] max-w-md">
        <button
          onClick={() => setTab("video")}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold transition flex items-center justify-center gap-2 ${
            tab === "video"
              ? "bg-violet-600 text-white shadow-lg shadow-violet-600/30"
              : "text-gray-400 hover:text-white"
          }`}
        >
          <Film className="w-4 h-4" />
          <span>Video + Audio Merged</span>
        </button>

        <button
          onClick={() => setTab("audio")}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold transition flex items-center justify-center gap-2 ${
            tab === "audio"
              ? "bg-cyan-600 text-white shadow-lg shadow-cyan-600/30"
              : "text-gray-400 hover:text-white"
          }`}
        >
          <Music className="w-4 h-4" />
          <span>Audio Only (Lossless/MP3)</span>
        </button>
      </div>

      {/* Video Quality Picker */}
      {tab === "video" && (
        <div className="glass-panel p-5 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Film className="w-4 h-4 text-violet-400" />
              <span>Select Video Resolution</span>
            </h3>
            <span className="text-xs text-gray-400">Containers: MP4 (H.264 / AAC)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {qualityPresets.map((preset) => {
              const isSelected = videoQuality === preset.value;
              return (
                <div
                  key={preset.value}
                  onClick={() => setVideoQuality(preset.value)}
                  className={`cursor-pointer p-3.5 rounded-xl border transition flex flex-col justify-between ${
                    isSelected
                      ? "bg-violet-950/40 border-violet-500 shadow-lg shadow-violet-500/10 ring-1 ring-violet-500/50"
                      : "bg-white/[0.02] border-white/[0.06] hover:border-white/[0.15]"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-bold text-white">{preset.label}</span>
                    {isSelected && <Check className="w-4 h-4 text-violet-400" />}
                  </div>
                  <span className="text-[11px] text-gray-400">{preset.desc}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Audio Extraction Picker */}
      {tab === "audio" && (
        <div className="glass-panel p-5 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Music className="w-4 h-4 text-cyan-400" />
              <span>Select Audio Codec & Bitrate</span>
            </h3>
            <span className="text-xs text-gray-400">Extracts direct master stream</span>
          </div>

          {/* Formats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {audioPresets.map((preset) => {
              const isSelected = audioFormat === preset.format;
              return (
                <div
                  key={preset.format}
                  onClick={() => setAudioFormat(preset.format)}
                  className={`cursor-pointer p-3.5 rounded-xl border transition flex flex-col justify-between ${
                    isSelected
                      ? "bg-cyan-950/40 border-cyan-500 shadow-lg shadow-cyan-500/10 ring-1 ring-cyan-500/50"
                      : "bg-white/[0.02] border-white/[0.06] hover:border-white/[0.15]"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-bold text-white uppercase">{preset.format}</span>
                    {isSelected && <Check className="w-4 h-4 text-cyan-400" />}
                  </div>
                  <span className="text-[11px] text-gray-400">{preset.desc}</span>
                </div>
              );
            })}
          </div>

          {/* Bitrate Selector */}
          <div className="pt-2">
            <label className="text-xs text-gray-300 font-medium mb-2 block">Audio Bitrate</label>
            <div className="grid grid-cols-4 gap-2">
              {["320", "256", "192", "128"].map((br) => (
                <button
                  key={br}
                  type="button"
                  onClick={() => setAudioQuality(br)}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold border transition ${
                    audioQuality === br
                      ? "bg-cyan-600 text-white border-cyan-500"
                      : "bg-white/[0.02] border-white/[0.06] text-gray-400 hover:text-white"
                  }`}
                >
                  {br} kbps {br === "320" ? "(Max)" : ""}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Subtitles & Captions Selection */}
      {metadata.subtitles && metadata.subtitles.length > 0 && (
        <div className="glass-panel p-5 rounded-2xl space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Subtitles className="w-4 h-4 text-pink-400" />
              <span>Subtitles & Closed Captions ({metadata.subtitles.length} available)</span>
            </h3>

            {tab === "video" && (
              <label className="flex items-center gap-2 cursor-pointer text-xs text-gray-300">
                <input
                  type="checkbox"
                  checked={embedSubs}
                  onChange={(e) => setEmbedSubs(e.target.checked)}
                  className="rounded bg-black/40 border-white/20 text-violet-500 focus:ring-0"
                />
                <span>Embed directly into video</span>
              </label>
            )}
          </div>

          <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-1">
            {metadata.subtitles.map((sub) => {
              const active = selectedSubs.includes(sub.lang);
              return (
                <button
                  key={sub.lang}
                  type="button"
                  onClick={() => toggleSub(sub.lang)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition flex items-center gap-1.5 ${
                    active
                      ? "bg-pink-600/30 border-pink-500 text-pink-200"
                      : "bg-white/[0.03] border-white/[0.06] text-gray-400 hover:text-white"
                  }`}
                >
                  {active && <Check className="w-3 h-3 text-pink-400" />}
                  <span>{sub.name}</span>
                  {sub.is_auto && <span className="text-[9px] opacity-60">(Auto)</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Advanced Options Accordion */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="w-full p-4 flex items-center justify-between text-xs font-semibold text-gray-300 hover:text-white transition"
        >
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-violet-400" />
            <span>Advanced Post-Processing & Controls (SponsorBlock, Metadata, Rate Limit)</span>
          </div>
          {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showAdvanced && (
          <div className="p-5 pt-0 border-t border-white/[0.06] space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
              {/* SponsorBlock */}
              <label className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] cursor-pointer hover:border-white/[0.12]">
                <input
                  type="checkbox"
                  checked={sponsorblock}
                  onChange={(e) => setSponsorblock(e.target.checked)}
                  className="mt-0.5 rounded bg-black/40 border-white/20 text-violet-500"
                />
                <div>
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                    <span>SponsorBlock Integration</span>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Automatically cut sponsor promos, intro stings, and interaction reminders.
                  </p>
                </div>
              </label>

              {/* Embed Metadata & Chapters */}
              <label className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] cursor-pointer hover:border-white/[0.12]">
                <input
                  type="checkbox"
                  checked={embedMetadata}
                  onChange={(e) => setEmbedMetadata(e.target.checked)}
                  className="mt-0.5 rounded bg-black/40 border-white/20 text-violet-500"
                />
                <div>
                  <div className="font-semibold text-white">Embed Metadata & Chapters</div>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Save title, author, year, and chapter bookmarks into media file tags.
                  </p>
                </div>
              </label>

              {/* Embed Thumbnail */}
              <label className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] cursor-pointer hover:border-white/[0.12]">
                <input
                  type="checkbox"
                  checked={embedThumbnail}
                  onChange={(e) => setEmbedThumbnail(e.target.checked)}
                  className="mt-0.5 rounded bg-black/40 border-white/20 text-violet-500"
                />
                <div>
                  <div className="font-semibold text-white">Embed Cover Thumbnail</div>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Embed video cover artwork into MP4/MP3 file headers.
                  </p>
                </div>
              </label>

              {/* Rate Limit */}
              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-1">
                <div className="font-semibold text-white">Throttling / Speed Limit</div>
                <div className="flex items-center gap-2 mt-1">
                  <input
                    type="number"
                    placeholder="Unlimited"
                    value={rateLimit}
                    onChange={(e) => setRateLimit(e.target.value)}
                    className="w-24 px-2 py-1 rounded bg-black/40 border border-white/[0.1] text-white text-xs"
                  />
                  <span className="text-gray-400 text-xs">MB/s</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Main Download Action */}
      <div className="pt-2">
        <button
          onClick={handleDownload}
          disabled={loading}
          className="glow-btn w-full py-4 px-6 rounded-2xl text-base font-bold text-white flex items-center justify-center gap-3 shadow-xl shadow-violet-600/30 disabled:opacity-50 transition"
        >
          <Download className="w-5 h-5 text-white" />
          <span>
            Download {tab === "video" ? `Full Video (${videoQuality.toUpperCase()})` : `Audio (${audioFormat.toUpperCase()} ${audioQuality}k)`}
          </span>
        </button>
      </div>
    </div>
  );
};
