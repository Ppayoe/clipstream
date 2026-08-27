"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import { AlertCircle, CheckCircle2, Sparkles, X } from "lucide-react";

import { Navbar } from "@/components/Navbar";
import { HeroSection } from "@/components/HeroSection";
import { MetadataCard } from "@/components/MetadataCard";
import { BatchQueue } from "@/components/BatchQueue";
import { JobProgressTray } from "@/components/JobProgressTray";
import { JobsDashboardModal } from "@/components/JobsDashboardModal";
import { Footer } from "@/components/Footer";

import {
  MetadataResponse,
  DownloadRequest,
  ClipDownloadRequest,
  JobInfo,
} from "@/types";
import {
  fetchMetadata,
  startDownload,
  startClipDownload,
  startBatchDownload,
  fetchJobs,
  wsClient,
  getSessionId,
  getUserJobIds,
} from "@/lib/api";

export default function Home() {
  const [url, setUrl] = useState<string>("");
  const [metadata, setMetadata] = useState<MetadataResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [showBatchModalDirectly, setShowBatchModalDirectly] = useState<boolean>(false);

  // Jobs state
  const [jobs, setJobs] = useState<JobInfo[]>([]);
  const [isDashboardOpen, setIsDashboardOpen] = useState<boolean>(false);
  const prevCompletedJobIdsRef = useRef<Set<string>>(new Set());

  // WebSocket Live Subscription + Fallback Polling
  useEffect(() => {
    // Initial fetch of jobs for this browser session
    fetchJobs().then(setJobs).catch(console.error);

    // Connect WebSocket
    wsClient.connect();
    const unsubscribe = wsClient.subscribe((event) => {
      const mySid = getSessionId();
      const myJobIds = new Set(getUserJobIds());

      if (event.type === "initial_jobs") {
        const userJobs = (event.data || []).filter(
          (j: JobInfo) => (j.session_id && j.session_id === mySid) || myJobIds.has(j.job_id)
        );
        setJobs(userJobs);
      } else if (event.type === "job_update") {
        const updatedJob: JobInfo = event.data;
        const isMine =
          (updatedJob.session_id && updatedJob.session_id === mySid) ||
          myJobIds.has(updatedJob.job_id);

        if (!isMine) return;

        setJobs((prev) => {
          const exists = prev.some((j) => j.job_id === updatedJob.job_id);
          if (exists) {
            return prev.map((j) => (j.job_id === updatedJob.job_id ? updatedJob : j));
          } else {
            return [updatedJob, ...prev];
          }
        });

        // Trigger confetti if newly completed
        if (updatedJob.status === "completed" && !prevCompletedJobIdsRef.current.has(updatedJob.job_id)) {
          prevCompletedJobIdsRef.current.add(updatedJob.job_id);
          try {
            confetti({
              particleCount: 80,
              spread: 70,
              origin: { y: 0.85, x: 0.85 },
              colors: ["#8b5cf6", "#06b6d4", "#ec4899", "#10b981"],
            });
          } catch {
            // ignore
          }
        }
      }
    });

    // Fallback periodic poll every 3 seconds for resilience
    const interval = setInterval(() => {
      fetchJobs().then(setJobs).catch(() => {});
    }, 3000);

    return () => {
      unsubscribe();
      wsClient.disconnect();
      clearInterval(interval);
    };
  }, []);

  // Handle URL analyze
  const handleFetchMetadata = async (targetUrl?: string) => {
    const toFetch = targetUrl || url;
    if (!toFetch.trim()) return;

    setLoading(true);
    setError(null);
    setShowBatchModalDirectly(false);

    try {
      const data = await fetchMetadata(toFetch.trim());
      setMetadata(data);
    } catch (err: any) {
      setError(err.message || "Failed to inspect media. Check if URL is valid and accessible.");
      setMetadata(null);
    } finally {
      setLoading(false);
    }
  };

  // Standard Download Dispatch
  const handleStartDownload = async (req: DownloadRequest) => {
    setError(null);
    try {
      await startDownload(req);
      // Refresh jobs list immediately
      const currentJobs = await fetchJobs();
      setJobs(currentJobs);
    } catch (err: any) {
      setError(err.message || "Failed to start download");
    }
  };

  // Clip Download Dispatch (Headline Feature)
  const handleStartClipDownload = async (req: ClipDownloadRequest) => {
    setError(null);
    try {
      await startClipDownload(req);
      const currentJobs = await fetchJobs();
      setJobs(currentJobs);
    } catch (err: any) {
      setError(err.message || "Failed to start clip download");
    }
  };

  // Batch Download Dispatch
  const handleStartBatchDownload = async (
    items: { url: string; media_type?: "video" | "audio"; video_quality?: string; audio_format?: string }[]
  ) => {
    setError(null);
    try {
      await startBatchDownload(items);
      const currentJobs = await fetchJobs();
      setJobs(currentJobs);
      setShowBatchModalDirectly(false);
    } catch (err: any) {
      setError(err.message || "Failed to start batch download");
    }
  };

  const activeJobsCount = jobs.filter(
    (j) => j.status === "queued" || j.status === "downloading" || j.status === "processing"
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-[#07070d] text-white selection:bg-violet-500 selection:text-white relative">
      {/* Background ambient lighting */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-radial-gradient from-violet-900/15 via-transparent to-transparent blur-3xl" />
      </div>

      {/* Top Navbar */}
      <Navbar
        activeJobsCount={activeJobsCount}
        onOpenJobsModal={() => setIsDashboardOpen(true)}
      />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full z-10 space-y-8 pb-16">
        {/* Hero Section */}
        <HeroSection
          url={url}
          setUrl={setUrl}
          onFetchMetadata={handleFetchMetadata}
          loading={loading}
          onSelectBatchMode={() => setShowBatchModalDirectly(true)}
        />

        {/* Global Error Banner */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="max-w-3xl mx-auto p-4 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-rose-200 text-xs sm:text-sm flex items-center justify-between gap-3 shadow-xl"
            >
              <div className="flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                onClick={() => setError(null)}
                className="p-1 rounded-lg text-rose-300 hover:text-white hover:bg-rose-900/50 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Direct Batch Queue View if opened from hero */}
        {showBatchModalDirectly && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-3xl mx-auto"
          >
            <BatchQueue
              onStartBatchDownload={handleStartBatchDownload}
              loading={loading}
            />
          </motion.div>
        )}

        {/* Metadata & Clip / Full Downloader Card */}
        <AnimatePresence>
          {metadata && !showBatchModalDirectly && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
            >
              <MetadataCard
                metadata={metadata}
                onStartDownload={handleStartDownload}
                onStartClipDownload={handleStartClipDownload}
                onStartBatchDownload={handleStartBatchDownload}
                loading={loading}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Sticky Mini Job Progress Tray (Bottom-Right) */}
      <JobProgressTray
        jobs={jobs}
        onOpenDashboard={() => setIsDashboardOpen(true)}
      />

      {/* Full Jobs Manager Modal */}
      <JobsDashboardModal
        isOpen={isDashboardOpen}
        onClose={() => setIsDashboardOpen(false)}
        jobs={jobs}
        onRefresh={() => fetchJobs().then(setJobs)}
      />

      {/* Footer with Legal Notice */}
      <Footer />
    </div>
  );
}
