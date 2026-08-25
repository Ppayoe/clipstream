"use client";

import React, { useState } from "react";
import {
  X,
  Download,
  Trash2,
  XCircle,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  HardDrive,
  Scissors,
  Film,
  Music,
  ExternalLink,
  Search,
} from "lucide-react";
import { JobInfo } from "@/types";
import { getDownloadUrl, cancelOrDeleteJob } from "@/lib/api";

interface JobsDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  jobs: JobInfo[];
  onRefresh: () => void;
}

export const JobsDashboardModal: React.FC<JobsDashboardModalProps> = ({
  isOpen,
  onClose,
  jobs,
  onRefresh,
}) => {
  const [filter, setFilter] = useState<"all" | "active" | "completed">("all");
  const [search, setSearch] = useState<string>("");

  if (!isOpen) return null;

  const filteredJobs = jobs.filter((job) => {
    const matchesSearch = (job.title || "").toLowerCase().includes(search.toLowerCase()) || job.job_id.includes(search);
    if (!matchesSearch) return false;
    if (filter === "active") {
      return job.status === "queued" || job.status === "downloading" || job.status === "processing";
    }
    if (filter === "completed") {
      return job.status === "completed";
    }
    return true;
  });

  const handleCancelOrDelete = async (jobId: string) => {
    try {
      await cancelOrDeleteJob(jobId);
      onRefresh();
    } catch (e) {
      console.error("Action error:", e);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-fade-in">
      <div className="glass-panel w-full max-w-3xl rounded-3xl p-6 shadow-2xl border border-white/[0.1] max-h-[90vh] flex flex-col space-y-4">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-violet-600/20 border border-violet-500/30 text-violet-400">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Download Queue & History</h2>
              <p className="text-xs text-gray-400">
                {jobs.length} total tasks • {jobs.filter((j) => j.status === "completed").length} ready for download
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/[0.08] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => setFilter("all")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                filter === "all"
                  ? "bg-violet-600 text-white"
                  : "bg-white/[0.03] text-gray-400 hover:text-white"
              }`}
            >
              All ({jobs.length})
            </button>
            <button
              onClick={() => setFilter("active")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                filter === "active"
                  ? "bg-violet-600 text-white"
                  : "bg-white/[0.03] text-gray-400 hover:text-white"
              }`}
            >
              Active ({jobs.filter((j) => j.status === "downloading" || j.status === "queued" || j.status === "processing").length})
            </button>
            <button
              onClick={() => setFilter("completed")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                filter === "completed"
                  ? "bg-violet-600 text-white"
                  : "bg-white/[0.03] text-gray-400 hover:text-white"
              }`}
            >
              Completed ({jobs.filter((j) => j.status === "completed").length})
            </button>
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search downloads..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-black/40 border border-white/[0.08] text-xs text-white placeholder-gray-500 focus:outline-none focus:border-violet-500"
            />
          </div>
        </div>

        {/* Jobs List */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-[300px]">
          {filteredJobs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-gray-500 space-y-2">
              <Download className="w-10 h-10 stroke-1 text-gray-600" />
              <p className="text-sm font-medium">No tasks found in this view</p>
              <p className="text-xs text-gray-600">Start a clip or full download to view progress here.</p>
            </div>
          ) : (
            filteredJobs.map((job) => {
              const isWorking =
                job.status === "queued" ||
                job.status === "downloading" ||
                job.status === "processing";
              const isCompleted = job.status === "completed";
              const isFailed = job.status === "error";
              const isCancelled = job.status === "cancelled";

              return (
                <div
                  key={job.job_id}
                  className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] hover:border-white/[0.12] transition space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {/* Icon */}
                      <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] shrink-0 mt-0.5">
                        {job.is_clip ? (
                          <Scissors className="w-4 h-4 text-cyan-400" />
                        ) : job.mode === "audio" ? (
                          <Music className="w-4 h-4 text-pink-400" />
                        ) : (
                          <Film className="w-4 h-4 text-violet-400" />
                        )}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs sm:text-sm font-bold text-white truncate max-w-md">
                            {job.title || "Processing download..."}
                          </h4>
                          {job.is_clip && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                              {job.segments_count > 1 ? `${job.segments_count} Clips` : "Clip Cut"}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-400">
                          {job.duration_str && <span>Duration: {job.duration_str}</span>}
                          {job.file_size_str && <span>Size: {job.file_size_str}</span>}
                          <span className="font-mono text-gray-500">ID: {job.job_id}</span>
                        </div>
                      </div>
                    </div>

                    {/* Status Badge & Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                      {isCompleted && (
                        <a
                          href={getDownloadUrl(job.job_id)}
                          download
                          className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-600/20 transition"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download File</span>
                        </a>
                      )}

                      {isWorking && (
                        <button
                          onClick={() => handleCancelOrDelete(job.job_id)}
                          className="p-2 rounded-xl text-rose-400 hover:bg-rose-500/10 border border-rose-500/20 transition text-xs"
                          title="Cancel Job"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      )}

                      {!isWorking && (
                        <button
                          onClick={() => handleCancelOrDelete(job.job_id)}
                          className="p-2 rounded-xl text-gray-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                          title="Delete from list"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Progress Bar & Details */}
                  {isWorking && (
                    <div className="space-y-1.5 pt-1">
                      <div className="w-full h-2 rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-600 via-cyan-500 to-pink-500 transition-all duration-300 animate-pulse"
                          style={{
                            width: `${Math.max(5, job.progress.percent || 0)}%`,
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-gray-400 font-mono">
                        <span className="text-gray-300">{job.progress.stage_text}</span>
                        <div className="flex items-center gap-3">
                          {job.status === "downloading" && (
                            <>
                              <span>{job.progress.speed_str}</span>
                              <span>ETA: {job.progress.eta_str}</span>
                            </>
                          )}
                          <span className="font-bold text-white">{job.progress.percent.toFixed(1)}%</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {isFailed && (
                    <div className="p-2.5 rounded-xl bg-rose-950/30 border border-rose-500/20 text-xs text-rose-300 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                      <span className="truncate">{job.error || "An error occurred during extraction."}</span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
