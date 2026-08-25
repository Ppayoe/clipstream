"use client";

import React, { useState } from "react";
import {
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronUp,
  ChevronDown,
  X,
  Sparkles,
  ExternalLink,
  Layers,
} from "lucide-react";
import { JobInfo } from "@/types";
import { getDownloadUrl } from "@/lib/api";

interface JobProgressTrayProps {
  jobs: JobInfo[];
  onOpenDashboard: () => void;
}

export const JobProgressTray: React.FC<JobProgressTrayProps> = ({
  jobs,
  onOpenDashboard,
}) => {
  const [expanded, setExpanded] = useState<boolean>(true);

  // Filter jobs that are recent or active
  const activeOrRecentJobs = jobs.slice(0, 4);

  if (activeOrRecentJobs.length === 0) return null;

  const activeCount = jobs.filter(
    (j) => j.status === "queued" || j.status === "downloading" || j.status === "processing"
  ).length;

  const latestJob = activeOrRecentJobs[0];

  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-sm w-full animate-slide-up">
      <div className="glass-panel rounded-2xl p-4 shadow-2xl border border-violet-500/30 bg-[#0c0d18]/90 backdrop-blur-2xl">
        {/* Header Bar */}
        <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
          <div className="flex items-center gap-2">
            <div className="relative">
              {activeCount > 0 ? (
                <div className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              )}
            </div>
            <span className="text-xs font-bold text-white">
              {activeCount > 0
                ? `Downloading (${activeCount} active)`
                : "Tasks Completed"}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={onOpenDashboard}
              className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/[0.08] transition text-[11px] font-medium px-2"
              title="Open full downloads manager"
            >
              View All
            </button>
            <button
              onClick={() => setExpanded(!expanded)}
              className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/[0.08] transition"
            >
              {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Content Preview */}
        {expanded && (
          <div className="mt-3 space-y-3 max-h-60 overflow-y-auto pr-1">
            {activeOrRecentJobs.map((job) => {
              const isDone = job.status === "completed";
              const isFailed = job.status === "error";
              const isWorking =
                job.status === "downloading" ||
                job.status === "processing" ||
                job.status === "queued";

              return (
                <div
                  key={job.job_id}
                  className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-white truncate max-w-[190px]">
                      {job.title || "Processing media..."}
                    </p>
                    {isDone && (
                      <a
                        href={getDownloadUrl(job.job_id)}
                        download
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-bold border border-emerald-500/30 transition flex items-center gap-1 shrink-0 text-[11px]"
                      >
                        <Download className="w-3 h-3" />
                        <span>Save</span>
                      </a>
                    )}
                  </div>

                  {/* Progress bar */}
                  {isWorking && (
                    <div className="space-y-1">
                      <div className="w-full h-1.5 rounded-full bg-white/[0.1] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all duration-300 animate-pulse"
                          style={{
                            width: `${Math.max(5, job.progress.percent || 0)}%`,
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-gray-400 font-mono">
                        <span className="truncate max-w-[140px] text-gray-300">
                          {job.progress.stage_text}
                        </span>
                        <span>{job.progress.percent.toFixed(0)}%</span>
                      </div>
                    </div>
                  )}

                  {/* Speed & ETA */}
                  {job.status === "downloading" && (
                    <div className="flex items-center justify-between text-[10px] text-gray-400 font-mono">
                      <span>Speed: {job.progress.speed_str}</span>
                      <span>ETA: {job.progress.eta_str}</span>
                    </div>
                  )}

                  {isFailed && (
                    <div className="text-[11px] text-rose-400 flex items-center gap-1 truncate">
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      <span>{job.error || "Download error occurred"}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
