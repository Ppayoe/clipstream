"use client";

import React from "react";
import { ShieldCheck, Info, Heart, Zap, Lock } from "lucide-react";

export const Footer: React.FC = () => {
  return (
    <footer className="w-full border-t border-white/[0.08] bg-[#050509] py-10 mt-20 text-gray-400 text-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Compliance Notice Banner */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/[0.02] border border-white/[0.06] mb-8 flex flex-col md:flex-row items-start md:items-center gap-4">
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="text-gray-300 text-xs leading-relaxed space-y-1">
            <p className="font-semibold text-gray-200">Legal & Fair Use Disclaimer</p>
            <p className="text-gray-400">
              This application is a personal media utility built upon the open-source <code className="text-violet-400">yt-dlp</code> and <code className="text-cyan-400">FFmpeg</code> engines. Users are strictly responsible for complying with all applicable copyright laws, licensing terms, and the Terms of Service of content providers. Only download content you own, have explicit permission to use, or that falls under Fair Use and Creative Commons licenses.
            </p>
          </div>
        </div>

        {/* Footer Meta Grid */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-white/[0.04]">
          <div className="flex items-center gap-2 text-gray-400">
            <span>Powered by</span>
            <span className="text-violet-400 font-medium">yt-dlp</span>
            <span>•</span>
            <span className="text-cyan-400 font-medium">FFmpeg Engine</span>
            <span>•</span>
            <span className="text-pink-400 font-medium">Next.js & FastAPI</span>
          </div>

          <div className="flex items-center gap-6 text-gray-500">
            <div className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Auto Temp-File Cleanup</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>High-Speed Lossless Extraction</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};
