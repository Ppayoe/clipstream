import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ClipStream - Precision Video & Audio Clip Downloader",
  description: "Next-generation media segment extractor and downloader powered by yt-dlp and FFmpeg. Download exact video clips, extract studio-quality audio, and trim without downloading the full file.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#07070d] text-white selection:bg-violet-500 selection:text-white">
        {children}
      </body>
    </html>
  );
}
