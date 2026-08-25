"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Scissors,
  Play,
  Pause,
  RotateCcw,
  Plus,
  Trash2,
  Settings2,
  Clock,
  Sparkles,
  Layers,
  FileArchive,
  Film,
  Music,
  Check,
  ChevronRight,
  Info,
} from "lucide-react";
import {
  MetadataResponse,
  ClipSegment,
  ClipDownloadRequest,
} from "@/types";
import { formatTimePrecise, formatTimeSeconds, parseTimeToSeconds } from "@/lib/api";

interface ClipDownloaderProps {
  metadata: MetadataResponse;
  onStartClipDownload: (req: ClipDownloadRequest) => void;
  loading: boolean;
}

export const ClipDownloader: React.FC<ClipDownloaderProps> = ({
  metadata,
  onStartClipDownload,
  loading,
}) => {
  const totalDuration = metadata.duration || 100;

  // Multi-segment state
  const [segments, setSegments] = useState<ClipSegment[]>([
    {
      id: "seg-1",
      start: 0,
      end: Math.min(30, totalDuration),
      label: "Clip 1",
    },
  ]);
  const [activeSegmentIndex, setActiveSegmentIndex] = useState<number>(0);

  // Video playback & scrubbing state
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [previewingClip, setPreviewingClip] = useState<boolean>(false);
  const previewTimerRef = useRef<any>(null);

  // Dragging state
  const trackRef = useRef<HTMLDivElement>(null);
  const [draggingHandle, setDraggingHandle] = useState<"start" | "end" | "middle" | null>(null);
  const dragStartPosRef = useRef<{ clientX: number; origStart: number; origEnd: number }>({
    clientX: 0,
    origStart: 0,
    origEnd: 0,
  });

  // Settings
  const [mode, setMode] = useState<"reencode" | "copy">("reencode");
  const [outputAction, setOutputAction] = useState<"merge" | "zip">("merge");
  const [videoQuality, setVideoQuality] = useState<string>("best");
  const [audioOnly, setAudioOnly] = useState<boolean>(false);
  const [audioFormat, setAudioFormat] = useState<string>("mp3");
  const [outputFormat, setOutputFormat] = useState<string>("mp4");

  const activeSeg = segments[activeSegmentIndex] || segments[0];

  // Active segment start / end string inputs for manual typing
  const [startInput, setStartInput] = useState<string>(formatTimePrecise(activeSeg.start));
  const [endInput, setEndInput] = useState<string>(formatTimePrecise(activeSeg.end));

  // Sync inputs when active segment changes
  useEffect(() => {
    if (activeSeg) {
      setStartInput(formatTimePrecise(activeSeg.start));
      setEndInput(formatTimePrecise(activeSeg.end));
    }
  }, [activeSegmentIndex, activeSeg?.start, activeSeg?.end]);

  const updateActiveSegment = (startVal: number, endVal: number) => {
    const safeStart = Math.max(0, Math.min(startVal, totalDuration));
    const safeEnd = Math.max(safeStart + 0.5, Math.min(endVal, totalDuration));

    setSegments((prev) =>
      prev.map((seg, idx) =>
        idx === activeSegmentIndex
          ? { ...seg, start: safeStart, end: safeEnd }
          : seg
      )
    );
  };

  // Draggable logic calculation
  const getSecFromClientX = (clientX: number): number => {
    if (!trackRef.current) return 0;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * totalDuration;
  };

  const startDrag = (handle: "start" | "end" | "middle", e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingHandle(handle);
    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    dragStartPosRef.current = {
      clientX,
      origStart: activeSeg.start,
      origEnd: activeSeg.end,
    };
  };

  useEffect(() => {
    if (!draggingHandle) return;

    const onMove = (e: MouseEvent | TouchEvent) => {
      const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
      if (draggingHandle === "start") {
        const sec = getSecFromClientX(clientX);
        const newStart = Math.max(0, Math.min(sec, activeSeg.end - 0.5));
        updateActiveSegment(newStart, activeSeg.end);
      } else if (draggingHandle === "end") {
        const sec = getSecFromClientX(clientX);
        const newEnd = Math.max(activeSeg.start + 0.5, Math.min(sec, totalDuration));
        updateActiveSegment(activeSeg.start, newEnd);
      } else if (draggingHandle === "middle") {
        if (!trackRef.current) return;
        const rect = trackRef.current.getBoundingClientRect();
        const deltaX = clientX - dragStartPosRef.current.clientX;
        const deltaSec = (deltaX / rect.width) * totalDuration;
        const dur = dragStartPosRef.current.origEnd - dragStartPosRef.current.origStart;
        let newStart = dragStartPosRef.current.origStart + deltaSec;
        let newEnd = dragStartPosRef.current.origEnd + deltaSec;
        if (newStart < 0) {
          newStart = 0;
          newEnd = dur;
        } else if (newEnd > totalDuration) {
          newEnd = totalDuration;
          newStart = totalDuration - dur;
        }
        updateActiveSegment(newStart, newEnd);
      }
    };

    const onUp = () => {
      setDraggingHandle(null);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    window.addEventListener("touchmove", onMove);
    window.addEventListener("touchend", onUp);

    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onUp);
    };
  }, [draggingHandle, activeSeg.start, activeSeg.end, totalDuration]);

  const handleTrackClick = (e: React.MouseEvent) => {
    if (draggingHandle) return;
    const sec = getSecFromClientX(e.clientX);
    const distToStart = Math.abs(sec - activeSeg.start);
    const distToEnd = Math.abs(sec - activeSeg.end);
    if (distToStart < distToEnd) {
      updateActiveSegment(Math.min(sec, activeSeg.end - 0.5), activeSeg.end);
    } else {
      updateActiveSegment(activeSeg.start, Math.max(activeSeg.start + 0.5, sec));
    }
  };

  const handleManualStartCommit = (val: string) => {
    const sec = parseTimeToSeconds(val);
    updateActiveSegment(sec, activeSeg.end);
    setStartInput(formatTimePrecise(sec));
  };

  const handleManualEndCommit = (val: string) => {
    const sec = parseTimeToSeconds(val);
    updateActiveSegment(activeSeg.start, sec);
    setEndInput(formatTimePrecise(sec));
  };

  const adjustActiveTime = (field: "start" | "end", delta: number) => {
    if (field === "start") {
      const newStart = Math.max(0, activeSeg.start + delta);
      updateActiveSegment(newStart, activeSeg.end);
    } else {
      const newEnd = Math.min(totalDuration, activeSeg.end + delta);
      updateActiveSegment(activeSeg.start, newEnd);
    }
  };

  const addSegment = () => {
    const lastSeg = segments[segments.length - 1];
    const newStart = lastSeg ? Math.min(lastSeg.end + 5, totalDuration - 10) : 0;
    const newEnd = Math.min(newStart + 20, totalDuration);
    const newId = `seg-${Date.now()}`;
    const newSeg: ClipSegment = {
      id: newId,
      start: Math.max(0, newStart),
      end: Math.max(newStart + 1, newEnd),
      label: `Clip ${segments.length + 1}`,
    };
    setSegments([...segments, newSeg]);
    setActiveSegmentIndex(segments.length);
  };

  const removeSegment = (idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (segments.length <= 1) return;
    const newSegments = segments.filter((_, i) => i !== idx);
    setSegments(newSegments);
    setActiveSegmentIndex(Math.max(0, idx - 1));
  };

  const selectChapter = (ch: { start_time: number; end_time: number; title: string }) => {
    updateActiveSegment(ch.start_time, ch.end_time);
    setCurrentTime(ch.start_time);
  };

  // Preview playback simulation / range playback
  const togglePreviewClip = () => {
    if (previewingClip) {
      clearInterval(previewTimerRef.current);
      setPreviewingClip(false);
      setIsPlaying(false);
    } else {
      setPreviewingClip(true);
      setIsPlaying(true);
      setCurrentTime(activeSeg.start);

      if (previewTimerRef.current) clearInterval(previewTimerRef.current);
      previewTimerRef.current = setInterval(() => {
        setCurrentTime((prev) => {
          if (prev >= activeSeg.end) {
            clearInterval(previewTimerRef.current);
            setPreviewingClip(false);
            setIsPlaying(false);
            return activeSeg.start;
          }
          return prev + 0.1;
        });
      }, 100);
    }
  };

  useEffect(() => {
    return () => {
      if (previewTimerRef.current) clearInterval(previewTimerRef.current);
    };
  }, []);

  // Calculate total clipped duration across all segments
  const totalClippedSeconds = segments.reduce((sum, seg) => sum + (seg.end - seg.start), 0);

  // Estimate file size
  const estimatedMB = audioOnly
    ? (totalClippedSeconds * 0.04).toFixed(1)
    : (totalClippedSeconds * 0.35).toFixed(1);

  // Handle download dispatch
  const handleDownload = () => {
    const req: ClipDownloadRequest = {
      url: metadata.url,
      format_id: "best",
      video_quality: videoQuality,
      segments: segments.map((s) => ({
        start: s.start,
        end: s.end,
        label: s.label,
      })),
      mode: mode,
      output_action: segments.length > 1 ? outputAction : "merge",
      output_format: audioOnly ? audioFormat : outputFormat,
      audio_only: audioOnly,
      audio_format: audioFormat,
      embed_metadata: true,
    };
    onStartClipDownload(req);
  };

  // Percentage calculations for slider handles
  const startPct = Math.max(0, Math.min(100, (activeSeg.start / totalDuration) * 100));
  const endPct = Math.max(0, Math.min(100, (activeSeg.end / totalDuration) * 100));
  const playheadPct = Math.max(0, Math.min(100, (currentTime / totalDuration) * 100));

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Visual Header Badge */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-r from-violet-950/40 via-slate-900/50 to-cyan-950/30 border border-violet-500/20">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-violet-600/20 border border-violet-500/40 text-violet-300">
            <Scissors className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              Precise Segment Downloader
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-semibold border border-cyan-500/30">
                ⭐ Interactive Trimmer
              </span>
            </h2>
            <p className="text-xs text-gray-400">
              Drag the purple/cyan markers or click anywhere along the waveform to set your exact clip boundaries.
            </p>
          </div>
        </div>

        {/* Total clipped time stats pill */}
        <div className="flex items-center gap-4 bg-white/[0.04] px-4 py-2 rounded-xl border border-white/[0.08]">
          <div className="text-right">
            <div className="text-[11px] text-gray-400">Clip Duration</div>
            <div className="text-sm font-bold text-cyan-400">{formatTimeSeconds(totalClippedSeconds)}</div>
          </div>
          <div className="w-px h-6 bg-white/10" />
          <div className="text-right">
            <div className="text-[11px] text-gray-400">Est. Size</div>
            <div className="text-sm font-bold text-violet-300">~{estimatedMB} MB</div>
          </div>
        </div>
      </div>

      {/* Video Preview & Timeline Scrubber Card */}
      <div className="glass-panel p-5 rounded-2xl space-y-5">
        {/* Media Preview Player / Thumbnail */}
        <div className="relative aspect-video max-h-[360px] w-full rounded-xl overflow-hidden bg-black/80 border border-white/[0.08] flex items-center justify-center">
          {metadata.url.includes("youtube.com") || metadata.url.includes("youtu.be") ? (
            <iframe
              src={`https://www.youtube.com/embed/${metadata.id}?start=${Math.floor(
                activeSeg.start
              )}&end=${Math.ceil(activeSeg.end)}&autoplay=0`}
              title="Preview Player"
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : metadata.thumbnail ? (
            <div className="relative w-full h-full flex items-center justify-center">
              <img
                src={metadata.thumbnail}
                alt={metadata.title}
                className="w-full h-full object-cover opacity-60"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-white text-xs">
                <span className="font-semibold truncate max-w-[70%]">{metadata.title}</span>
                <span className="bg-black/60 px-2.5 py-1 rounded-md">{metadata.duration_str}</span>
              </div>
            </div>
          ) : (
            <div className="text-gray-500 text-sm flex items-center gap-2">
              <Film className="w-6 h-6 text-violet-400" />
              <span>Video Stream Ready</span>
            </div>
          )}

          {/* Floating clip indicator badge */}
          <div className="absolute top-3 left-3 px-3 py-1 rounded-lg bg-black/80 backdrop-blur-md border border-white/15 text-xs text-white flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-violet-400 animate-pulse" />
            <span>
              Active: {formatTimePrecise(activeSeg.start)} ➔ {formatTimePrecise(activeSeg.end)}
            </span>
          </div>
        </div>

        {/* INTERACTIVE DUAL-HANDLE TIMELINE SCRUBBER */}
        <div className="space-y-3 pt-3">
          <div className="flex items-center justify-between text-xs text-gray-400 font-mono">
            <span>00:00.00</span>
            <div className="flex items-center gap-2 text-violet-300 font-semibold">
              <Clock className="w-3.5 h-3.5 text-cyan-400" />
              <span>Selected Window: {formatTimePrecise(activeSeg.end - activeSeg.start)}</span>
            </div>
            <span>{formatTimePrecise(totalDuration)}</span>
          </div>

          {/* Visual Timeline Track Container */}
          <div
            ref={trackRef}
            onClick={handleTrackClick}
            className="relative w-full h-14 rounded-2xl bg-slate-950/90 border border-white/[0.12] p-1 flex items-center select-none overflow-visible group cursor-pointer shadow-inner"
          >
            {/* Waveform / Visual grid texture background */}
            <div className="absolute inset-0 opacity-25 flex items-center justify-around pointer-events-none px-3">
              {Array.from({ length: 48 }).map((_, i) => (
                <div
                  key={i}
                  className="w-1 bg-violet-400 rounded-full transition-all"
                  style={{ height: `${25 + (Math.sin(i * 0.7) + 1) * 35}%` }}
                />
              ))}
            </div>

            {/* Chapter tick markers */}
            {metadata.chapters.map((ch, idx) => {
              const chPos = (ch.start_time / totalDuration) * 100;
              return (
                <div
                  key={idx}
                  className="absolute top-0 bottom-0 w-1 bg-cyan-400/50 z-10 hover:bg-cyan-300 cursor-pointer transition-colors"
                  style={{ left: `${chPos}%` }}
                  title={`Chapter: ${ch.title} (${ch.start_str})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectChapter(ch);
                  }}
                />
              );
            })}

            {/* Active Selected Segment Highlight Bar (Draggable Middle) */}
            <div
              onMouseDown={(e) => startDrag("middle", e)}
              onTouchStart={(e) => startDrag("middle", e)}
              className="absolute top-1 bottom-1 rounded-xl bg-gradient-to-r from-violet-600/70 via-indigo-500/70 to-cyan-500/70 border-y-2 border-cyan-400 shadow-xl shadow-violet-500/30 z-10 cursor-grab active:cursor-grabbing flex items-center justify-center transition-opacity hover:opacity-90"
              style={{
                left: `${startPct}%`,
                width: `${Math.max(1, endPct - startPct)}%`,
              }}
              title="Drag middle to slide selection window"
            >
              <div className="w-8 h-1 bg-white/40 rounded-full pointer-events-none" />
            </div>

            {/* Draggable Start Handle Pin (Violet) */}
            <div
              onMouseDown={(e) => startDrag("start", e)}
              onTouchStart={(e) => startDrag("start", e)}
              className="absolute top-0 bottom-0 w-8 -ml-4 z-30 flex flex-col items-center justify-center cursor-ew-resize group/handle"
              style={{ left: `${startPct}%` }}
            >
              {/* Floating Tooltip */}
              <div className="absolute -top-7 px-2 py-0.5 rounded-md bg-violet-950/90 border border-violet-400/50 text-[10px] font-mono text-violet-200 pointer-events-none whitespace-nowrap shadow-lg">
                {formatTimePrecise(activeSeg.start)}
              </div>
              {/* Visual Pin */}
              <div className="w-4 h-11 rounded-lg bg-gradient-to-b from-violet-400 to-violet-600 border-2 border-white shadow-lg shadow-violet-500/80 flex items-center justify-center transition-transform hover:scale-110 active:scale-125">
                <div className="w-0.5 h-5 bg-white/90 rounded-full" />
              </div>
            </div>

            {/* Draggable End Handle Pin (Cyan) */}
            <div
              onMouseDown={(e) => startDrag("end", e)}
              onTouchStart={(e) => startDrag("end", e)}
              className="absolute top-0 bottom-0 w-8 -ml-4 z-30 flex flex-col items-center justify-center cursor-ew-resize group/handle"
              style={{ left: `${endPct}%` }}
            >
              {/* Floating Tooltip */}
              <div className="absolute -top-7 px-2 py-0.5 rounded-md bg-cyan-950/90 border border-cyan-400/50 text-[10px] font-mono text-cyan-200 pointer-events-none whitespace-nowrap shadow-lg">
                {formatTimePrecise(activeSeg.end)}
              </div>
              {/* Visual Pin */}
              <div className="w-4 h-11 rounded-lg bg-gradient-to-b from-cyan-400 to-cyan-600 border-2 border-white shadow-lg shadow-cyan-500/80 flex items-center justify-center transition-transform hover:scale-110 active:scale-125">
                <div className="w-0.5 h-5 bg-white/90 rounded-full" />
              </div>
            </div>

            {/* Current Scrub Playhead */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white shadow-sm z-20 pointer-events-none transition-all"
              style={{ left: `${playheadPct}%` }}
            />
          </div>
        </div>

        {/* Quick Playback Preview Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2">
            <button
              onClick={togglePreviewClip}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-white transition shadow-sm"
            >
              {previewingClip ? (
                <>
                  <Pause className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Pause Preview</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-violet-400" />
                  <span>Preview Clip ({formatTimeSeconds(activeSeg.end - activeSeg.start)})</span>
                </>
              )}
            </button>

            <button
              onClick={() => {
                updateActiveSegment(0, totalDuration);
              }}
              className="p-2 rounded-xl text-xs text-gray-400 hover:text-white bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] transition"
              title="Reset to Full Video Range"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Chapter Quick Selector */}
          {metadata.chapters.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-1 text-xs">
              <span className="text-gray-500 text-[11px] shrink-0 font-medium">Chapters:</span>
              {metadata.chapters.slice(0, 4).map((ch, i) => (
                <button
                  key={i}
                  onClick={() => selectChapter(ch)}
                  className="px-2 py-1 rounded-lg bg-cyan-950/40 hover:bg-cyan-900/60 border border-cyan-500/20 text-cyan-300 text-[11px] truncate max-w-[140px] transition shrink-0"
                >
                  {ch.title}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* MANUAL PRECISION TIME ADJUSTMENT BOXES */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          {/* Start Time Box */}
          <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-violet-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-violet-400" />
                Start Marker
              </label>
              <span className="text-[11px] text-gray-400 font-mono">
                {activeSeg.start.toFixed(2)}s
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={startInput}
                onChange={(e) => setStartInput(e.target.value)}
                onBlur={(e) => handleManualStartCommit(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleManualStartCommit((e.target as any).value)}
                className="w-full px-3 py-2 rounded-lg bg-black/50 border border-violet-500/30 text-white font-mono text-sm focus:outline-none focus:border-violet-400"
                placeholder="00:00.00"
              />
            </div>

            {/* Precision Adjustment Step Buttons */}
            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                onClick={() => adjustActiveTime("start", -1)}
                className="px-2 py-1 rounded bg-white/[0.04] hover:bg-white/[0.1] text-gray-300 hover:text-white transition"
              >
                -1s
              </button>
              <button
                onClick={() => adjustActiveTime("start", -0.1)}
                className="px-2 py-1 rounded bg-white/[0.04] hover:bg-white/[0.1] text-gray-300 hover:text-white transition"
              >
                -0.1s
              </button>
              <button
                onClick={() => adjustActiveTime("start", 0.1)}
                className="px-2 py-1 rounded bg-white/[0.04] hover:bg-white/[0.1] text-gray-300 hover:text-white transition"
              >
                +0.1s
              </button>
              <button
                onClick={() => adjustActiveTime("start", 1)}
                className="px-2 py-1 rounded bg-white/[0.04] hover:bg-white/[0.1] text-gray-300 hover:text-white transition"
              >
                +1s
              </button>
              <button
                onClick={() => updateActiveSegment(currentTime, activeSeg.end)}
                className="ml-auto px-2.5 py-1 rounded bg-violet-600/20 hover:bg-violet-600/30 text-violet-300 border border-violet-500/30 transition text-[10px] font-medium"
              >
                Set to Playhead
              </button>
            </div>
          </div>

          {/* End Time Box */}
          <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-cyan-400" />
                End Marker
              </label>
              <span className="text-[11px] text-gray-400 font-mono">
                {activeSeg.end.toFixed(2)}s
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={endInput}
                onChange={(e) => setEndInput(e.target.value)}
                onBlur={(e) => handleManualEndCommit(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleManualEndCommit((e.target as any).value)}
                className="w-full px-3 py-2 rounded-lg bg-black/50 border border-cyan-500/30 text-white font-mono text-sm focus:outline-none focus:border-cyan-400"
                placeholder="00:00.00"
              />
            </div>

            {/* Precision Adjustment Step Buttons */}
            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                onClick={() => adjustActiveTime("end", -1)}
                className="px-2 py-1 rounded bg-white/[0.04] hover:bg-white/[0.1] text-gray-300 hover:text-white transition"
              >
                -1s
              </button>
              <button
                onClick={() => adjustActiveTime("end", -0.1)}
                className="px-2 py-1 rounded bg-white/[0.04] hover:bg-white/[0.1] text-gray-300 hover:text-white transition"
              >
                -0.1s
              </button>
              <button
                onClick={() => adjustActiveTime("end", 0.1)}
                className="px-2 py-1 rounded bg-white/[0.04] hover:bg-white/[0.1] text-gray-300 hover:text-white transition"
              >
                +0.1s
              </button>
              <button
                onClick={() => adjustActiveTime("end", 1)}
                className="px-2 py-1 rounded bg-white/[0.04] hover:bg-white/[0.1] text-gray-300 hover:text-white transition"
              >
                +1s
              </button>
              <button
                onClick={() => updateActiveSegment(activeSeg.start, currentTime)}
                className="ml-auto px-2.5 py-1 rounded bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 transition text-[10px] font-medium"
              >
                Set to Playhead
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* MULTI-SEGMENT CLIPS MANAGER */}
      <div className="glass-panel p-5 rounded-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-violet-400" />
            <h3 className="text-sm font-semibold text-white">Clip Segments Queue ({segments.length})</h3>
          </div>

          <button
            onClick={addSegment}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Another Clip</span>
          </button>
        </div>

        {/* Segments Pill List */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {segments.map((seg, idx) => {
            const isActive = idx === activeSegmentIndex;
            const dur = seg.end - seg.start;
            return (
              <div
                key={seg.id}
                onClick={() => setActiveSegmentIndex(idx)}
                className={`cursor-pointer p-3 rounded-xl border transition flex items-center justify-between ${
                  isActive
                    ? "bg-violet-950/40 border-violet-500 shadow-lg shadow-violet-500/10"
                    : "bg-white/[0.02] border-white/[0.06] hover:border-white/[0.15]"
                }`}
              >
                <div>
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <span>{seg.label || `Clip ${idx + 1}`}</span>
                    {isActive && <span className="w-1.5 h-1.5 rounded-full bg-violet-400" />}
                  </div>
                  <div className="text-[11px] text-gray-400 font-mono mt-0.5">
                    {formatTimeSeconds(seg.start)} – {formatTimeSeconds(seg.end)} ({dur.toFixed(1)}s)
                  </div>
                </div>

                {segments.length > 1 && (
                  <button
                    onClick={(e) => removeSegment(idx, e)}
                    className="p-1.5 rounded-lg text-gray-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                    title="Remove Clip"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* If multi-clip, show Merge vs Zip option */}
        {segments.length > 1 && (
          <div className="p-3 rounded-xl bg-violet-950/30 border border-violet-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
            <span className="text-gray-300 font-medium flex items-center gap-1.5">
              <FileArchive className="w-4 h-4 text-violet-400" />
              Multi-Clip Output Format:
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setOutputAction("merge")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  outputAction === "merge"
                    ? "bg-violet-600 text-white shadow-sm"
                    : "bg-white/[0.05] text-gray-400 hover:text-white"
                }`}
              >
                Concatenate (Single Video)
              </button>
              <button
                onClick={() => setOutputAction("zip")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  outputAction === "zip"
                    ? "bg-violet-600 text-white shadow-sm"
                    : "bg-white/[0.05] text-gray-400 hover:text-white"
                }`}
              >
                Separate Files (ZIP Archive)
              </button>
            </div>
          </div>
        )}
      </div>

      {/* CUTTING ENGINE & QUALITY SETTINGS */}
      <div className="glass-panel p-5 rounded-2xl space-y-4">
        <div className="flex items-center gap-2">
          <Settings2 className="w-4 h-4 text-cyan-400" />
          <h3 className="text-sm font-semibold text-white">Trimming Engine & Quality</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {/* Mode Selector */}
          <div>
            <label className="text-xs text-gray-400 mb-1.5 block">Cutting Precision</label>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/40 border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setMode("reencode")}
                className={`py-1.5 px-2 rounded-lg text-xs font-medium transition text-center ${
                  mode === "reencode"
                    ? "bg-violet-600 text-white"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                Frame-Accurate
              </button>
              <button
                type="button"
                onClick={() => setMode("copy")}
                className={`py-1.5 px-2 rounded-lg text-xs font-medium transition text-center ${
                  mode === "copy"
                    ? "bg-violet-600 text-white"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                Stream Copy (Fast)
              </button>
            </div>
            <p className="text-[10px] text-gray-500 mt-1">
              {mode === "reencode"
                ? "Exact microsecond cut via FFmpeg H.264"
                : "Zero re-encode loss, cuts on keyframe"}
            </p>
          </div>

          {/* Video Resolution */}
          <div>
            <label className="text-xs text-gray-400 mb-1.5 block">Output Resolution</label>
            <select
              value={videoQuality}
              onChange={(e) => setVideoQuality(e.target.value)}
              disabled={audioOnly}
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/[0.08] text-white text-xs focus:outline-none focus:border-violet-500 disabled:opacity-40"
            >
              <option value="best">Best Available (Auto)</option>
              <option value="2160p">4K (2160p)</option>
              <option value="1440p">2K (1440p)</option>
              <option value="1080p">1080p Full HD</option>
              <option value="720p">720p HD</option>
              <option value="480p">480p SD</option>
            </select>
          </div>

          {/* Audio Clip Toggle */}
          <div>
            <label className="text-xs text-gray-400 mb-1.5 block">Format Type</label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAudioOnly(false)}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-medium border transition flex items-center justify-center gap-1.5 ${
                  !audioOnly
                    ? "bg-violet-600/20 border-violet-500 text-violet-300"
                    : "bg-black/40 border-white/[0.08] text-gray-400"
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span>Video Clip</span>
              </button>
              <button
                type="button"
                onClick={() => setAudioOnly(true)}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-medium border transition flex items-center justify-center gap-1.5 ${
                  audioOnly
                    ? "bg-cyan-600/20 border-cyan-500 text-cyan-300"
                    : "bg-black/40 border-white/[0.08] text-gray-400"
                }`}
              >
                <Music className="w-3.5 h-3.5" />
                <span>Audio Clip</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* FINAL DOWNLOAD ACTION BAR */}
      <div className="pt-2">
        <button
          onClick={handleDownload}
          disabled={loading}
          className="glow-btn w-full py-4 px-6 rounded-2xl text-base font-bold text-white flex items-center justify-center gap-3 shadow-xl shadow-violet-600/30 disabled:opacity-50 transition"
        >
          <Scissors className="w-5 h-5 text-cyan-300" />
          <span>
            Download {segments.length > 1 ? `${segments.length} Clips` : "Selected Clip"}{" "}
            ({formatTimeSeconds(totalClippedSeconds)})
          </span>
          <ChevronRight className="w-5 h-5 text-white/70" />
        </button>
      </div>
    </div>
  );
};
