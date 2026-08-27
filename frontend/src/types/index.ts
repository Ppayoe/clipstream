export type JobStatus =
  | "queued"
  | "fetching_metadata"
  | "downloading"
  | "processing"
  | "completed"
  | "error"
  | "cancelled";

export interface VideoFormat {
  format_id: string;
  ext: string;
  resolution?: string;
  width?: number;
  height?: number;
  fps?: number;
  vcodec?: string;
  acodec?: string;
  filesize?: number;
  filesize_str?: string;
  format_note?: string;
  tbr?: number;
  vbr?: number;
  abr?: number;
  is_audio_only: boolean;
  is_video_only: boolean;
  is_combined: boolean;
}

export interface SubtitleTrack {
  lang: string;
  name: string;
  ext?: string;
  is_auto: boolean;
}

export interface Chapter {
  title: string;
  start_time: number;
  end_time: number;
  start_str: string;
  end_str: string;
}

export interface PlaylistEntry {
  id: string;
  title: string;
  duration?: number;
  duration_str?: string;
  thumbnail?: string;
  url: string;
  index: number;
}

export interface MetadataResponse {
  id: string;
  url: string;
  title: string;
  duration: number;
  duration_str: string;
  thumbnail?: string;
  thumbnails: string[];
  uploader?: string;
  channel?: string;
  view_count?: number;
  description?: string;
  formats: VideoFormat[];
  audio_formats: VideoFormat[];
  subtitles: SubtitleTrack[];
  chapters: Chapter[];
  is_playlist: boolean;
  playlist_count: number;
  playlist_entries: PlaylistEntry[];
  webpage_url?: string;
  extractor?: string;
}

export interface ClipSegment {
  id: string;
  start: number;
  end: number;
  label?: string;
}

export interface DownloadRequest {
  url: string;
  format_id?: string;
  media_type: "video" | "audio";
  audio_format?: string;
  audio_quality?: string;
  video_quality?: string;
  embed_subs?: boolean;
  sub_langs?: string[];
  write_subs?: boolean;
  embed_thumbnail?: boolean;
  embed_metadata?: boolean;
  embed_chapters?: boolean;
  sponsorblock?: boolean;
  sponsorblock_categories?: string[];
  rate_limit?: string;
  proxy?: string;
  playlist_items?: string;
  session_id?: string;
}

export interface ClipDownloadRequest {
  url: string;
  format_id?: string;
  video_quality?: string;
  segments: { start: number | string; end: number | string; label?: string }[];
  mode: "reencode" | "copy";
  output_action: "merge" | "zip";
  output_format?: string;
  audio_only?: boolean;
  audio_format?: string;
  audio_quality?: string;
  embed_subs?: boolean;
  embed_metadata?: boolean;
  session_id?: string;
}

export interface JobProgress {
  percent: number;
  downloaded_bytes: number;
  total_bytes: number;
  downloaded_str: string;
  total_str: string;
  speed_bytes: number;
  speed_str: string;
  eta_seconds?: number;
  eta_str: string;
  stage_text: string;
}

export interface JobInfo {
  job_id: string;
  url: string;
  title?: string;
  thumbnail?: string;
  duration_str?: string;
  status: JobStatus;
  progress: JobProgress;
  created_at: string;
  finished_at?: string;
  error?: string;
  file_name?: string;
  file_size?: number;
  file_size_str?: string;
  download_url?: string;
  is_clip: boolean;
  segments_count: number;
  mode?: string;
  session_id?: string;
}
