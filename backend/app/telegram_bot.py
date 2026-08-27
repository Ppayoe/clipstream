import os
import re
import sys
import asyncio
import logging
from pathlib import Path
from typing import Dict, Any, Optional

from telegram import (
    Update,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    WebAppInfo,
)
from telegram.ext import (
    Application,
    CommandHandler,
    MessageHandler,
    CallbackQueryHandler,
    ContextTypes,
    filters,
)
from telegram.constants import ParseMode

# Add parent path if running directly
sys.path.insert(0, str(Path(__file__).parent.parent))

from app.services.yt_service import yt_service, format_seconds, parse_time_to_seconds
from app.models.schemas import DownloadRequest, ClipDownloadRequest, ClipSegment, JobStatus
from app.services.job_manager import job_manager, format_bytes
from app.services.storage_service import storage_service

logging.basicConfig(
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s", level=logging.INFO
)
logger = logging.getLogger("ClipStreamBot")

BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
WEB_APP_URL = (
    os.environ.get("WEB_APP_URL")
    or os.environ.get("PUBLIC_URL")
    or os.environ.get("AZURE_APP_URL")
    or os.environ.get("APP_URL")
    or "https://clipstream-backend-26.azurewebsites.net"
).strip()

# In-memory session cache for pending clips / URLs
user_sessions: Dict[int, Dict[str, Any]] = {}


def extract_url_from_text(text: str) -> Optional[str]:
    """Finds first http/https URL in text."""
    match = re.search(r"https?://[^\s]+", text)
    return match.group(0) if match else None


def render_progress_bar(percent: float, downloaded: int, total: int, speed: float, eta: Optional[float] = None) -> str:
    """Renders a sleek Unicode progress bar for Telegram messages."""
    bars_total = 10
    filled = int(round(bars_total * (percent / 100.0)))
    filled = max(0, min(bars_total, filled))
    bar_str = "▰" * filled + "▱" * (bars_total - filled)
    
    speed_str = f"{format_bytes(speed)}/s" if speed > 0 else "..."
    size_str = f"{format_bytes(downloaded)} / {format_bytes(total)}" if total > 0 else format_bytes(downloaded)
    eta_str = f"ETA: {int(eta)}s" if eta and eta > 0 else ""

    parts = [f"`[{bar_str}]` *{percent:.1f}%*", size_str, speed_str]
    if eta_str:
        parts.append(eta_str)
    return " • ".join(parts)


async def start_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Sends welcome message and instructions."""
    web_app_btn = InlineKeyboardButton(
        "✨ Open Visual Web Trimmer", web_app=WebAppInfo(url=WEB_APP_URL)
    )
    keyboard = [[web_app_btn]]
    reply_markup = InlineKeyboardMarkup(keyboard)

    welcome_text = (
        "👋 *Welcome to ClipStream Bot!* 🎬\n\n"
        "I can download and *precisely trim* videos and audios from **YouTube**, **TikTok**, **Twitter/X**, **Instagram**, **Vimeo**, and 1,000+ sites.\n\n"
        "🚀 *How to use:*\n"
        "1️⃣ Simply **paste any video link** into this chat.\n"
        "2️⃣ Choose your resolution (*1080p, 720p*) or *Audio (MP3)*.\n"
        "3️⃣ Or select quick presets like *First 30s* or custom timestamps (`0:15 0:45`)!\n\n"
        "✂️ *Quick Commands:*\n"
        "• `/clip <url> <start> <end>` — One-line precision trim\n"
        "• `/mp3 <url>` — Instant high-bitrate MP3\n"
        "• `/help` — Full command list\n\n"
        "⚡ _Powered by yt-dlp & FFmpeg Native Engine (Zero Bot Blocks)._"
    )
    await update.message.reply_text(welcome_text, reply_markup=reply_markup, parse_mode=ParseMode.MARKDOWN)


async def help_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Sends detailed help and usage examples."""
    help_text = (
        "📖 *ClipStream Bot User Guide:*\n\n"
        "🔹 *Download / Inspect:* Send any media link directly.\n"
        "🔹 *Quick Trim:* `/clip <url> <start> <end>`\n"
        "   _Example:_ `/clip https://youtu.be/aqz-KE-bpKQ 00:10 00:40`\n"
        "🔹 *Audio Extractor:* `/mp3 <url>`\n\n"
        "⏱ *Timestamp formats supported:*\n"
        "• `MM:SS` (e.g. `01:30`)\n"
        "• `HH:MM:SS` (e.g. `01:05:20`)\n"
        "• Seconds (e.g. `45` or `90.5`)\n\n"
        "✨ *Features:*\n"
        "• Instant video stream playback inside Telegram (`supports_streaming`).\n"
        "• High bitrate MP3 (320 kbps) with title and cover art.\n"
        "• Visual Timeline Mini App scrubber."
    )
    await update.message.reply_text(help_text, parse_mode=ParseMode.MARKDOWN)


async def handle_url_message(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handles pasted media URLs and presents interactive download options."""
    if not update.message or not update.message.text:
        return

    text = update.message.text.strip()
    user_id = update.effective_user.id

    # Check if user is replying with trimming timestamps
    if user_id in user_sessions and user_sessions[user_id].get("awaiting_trim"):
        await handle_trim_timestamp_reply(update, context)
        return

    url = extract_url_from_text(text)
    if not url:
        return

    status_msg = await update.message.reply_text("🔍 *Inspecting media stream...*", parse_mode=ParseMode.MARKDOWN)

    try:
        meta = await yt_service.extract_metadata(url)
    except Exception as e:
        await status_msg.edit_text(f"❌ *Failed to inspect media:* {str(e)}", parse_mode=ParseMode.MARKDOWN)
        return

    # Cache metadata for this user session
    user_sessions[user_id] = {
        "url": url,
        "title": meta.title,
        "duration": meta.duration,
        "thumbnail": meta.thumbnail,
        "awaiting_trim": False,
    }

    dur = meta.duration or 0
    dur_str = meta.duration_str or format_seconds(dur)

    # Build sleek interactive inline keyboard
    keyboard = [
        # Presets Row
        [
            InlineKeyboardButton("⚡ First 30s", callback_data="clip_preset_0_30"),
            InlineKeyboardButton("⚡ 30s to 1m", callback_data="clip_preset_30_60"),
            InlineKeyboardButton("⚡ First 2m", callback_data="clip_preset_0_120"),
        ],
        # Full Video Quality Row
        [
            InlineKeyboardButton("🎬 Video 1080p", callback_data="dl_video_1080p"),
            InlineKeyboardButton("🎬 Video 720p", callback_data="dl_video_720p"),
            InlineKeyboardButton("🎬 Best Available", callback_data="dl_video_best"),
        ],
        # Audio & Custom Clip Row
        [
            InlineKeyboardButton("🎵 MP3 (320k)", callback_data="dl_audio_mp3"),
            InlineKeyboardButton("🎵 M4A Audio", callback_data="dl_audio_m4a"),
            InlineKeyboardButton("✂️ Custom Trim", callback_data="prompt_trim"),
        ],
        # Mini App Row
        [
            InlineKeyboardButton(
                "🌐 Open Visual Timeline Mini App",
                web_app=WebAppInfo(url=WEB_APP_URL),
            )
        ],
    ]
    reply_markup = InlineKeyboardMarkup(keyboard)

    caption = (
        f"🎥 *{meta.title}*\n\n"
        f"⏱ *Duration:* `{dur_str}`\n"
        f"👤 *Channel:* `{meta.uploader or 'Media Stream'}`\n"
        f"📺 *Resolutions:* `4K, 1440p, 1080p, 720p, 480p`\n\n"
        f"👇 *Select an option below to start download or trim:*"
    )

    try:
        if meta.thumbnail:
            await update.message.reply_photo(
                photo=meta.thumbnail,
                caption=caption,
                reply_markup=reply_markup,
                parse_mode=ParseMode.MARKDOWN,
            )
            await status_msg.delete()
        else:
            await status_msg.edit_text(caption, reply_markup=reply_markup, parse_mode=ParseMode.MARKDOWN)
    except Exception:
        await status_msg.edit_text(caption, reply_markup=reply_markup, parse_mode=ParseMode.MARKDOWN)


async def handle_callback_query(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handles button presses from inline keyboards."""
    query = update.callback_query
    await query.answer()

    data = query.data
    user_id = update.effective_user.id
    session = user_sessions.get(user_id)

    if not session or not session.get("url"):
        await query.edit_message_text("⚠️ Session expired. Please send the video link again.")
        return

    url = session["url"]
    title = session.get("title", "Video")

    # Quick clip presets
    if data.startswith("clip_preset_"):
        parts = data.replace("clip_preset_", "").split("_")
        st_sec, et_sec = float(parts[0]), float(parts[1])
        st_str, et_str = format_seconds(st_sec), format_seconds(et_sec)
        status_msg = await query.message.reply_text("⏳ *Starting precision clip trimming...*", parse_mode=ParseMode.MARKDOWN)
        asyncio.create_task(
            execute_telegram_clip_job(query, context, status_msg, url, st_str, et_str, title)
        )
    elif data.startswith("dl_video_"):
        quality = data.replace("dl_video_", "")
        await start_video_download_task(query, context, url, quality, title)
    elif data == "dl_audio_mp3":
        await start_audio_download_task(query, context, url, title, "mp3")
    elif data == "dl_audio_m4a":
        await start_audio_download_task(query, context, url, title, "m4a")
    elif data == "prompt_trim":
        session["awaiting_trim"] = True
        dur_str = format_seconds(session.get("duration", 0))
        trim_prompt = (
            f"✂️ *Custom Timestamp Trimmer*\n\n"
            f"Total Duration: `{dur_str}`\n\n"
            f"Reply with the start and end times in chat:\n"
            f"👉 Example: `00:15 00:45`\n"
            f"👉 Or: `01:30 02:15`\n"
            f"👉 Or seconds: `10 45`"
        )
        await query.message.reply_text(trim_prompt, parse_mode=ParseMode.MARKDOWN)


async def handle_trim_timestamp_reply(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handles user response with start and end times for trimming."""
    user_id = update.effective_user.id
    session = user_sessions.get(user_id)
    if not session:
        return

    session["awaiting_trim"] = False
    text = update.message.text.strip()
    parts = text.split()

    if len(parts) < 2:
        await update.message.reply_text(
            "⚠️ Invalid format. Please provide both start and end times (e.g. `00:10 00:45`).",
            parse_mode=ParseMode.MARKDOWN,
        )
        return

    start_str, end_str = parts[0], parts[1]
    url = session["url"]
    title = session.get("title", "Clipped Video")

    status_msg = await update.message.reply_text("⏳ *Starting precision clip job...*", parse_mode=ParseMode.MARKDOWN)
    asyncio.create_task(
        execute_telegram_clip_job(update, context, status_msg, url, start_str, end_str, title)
    )


async def clip_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Command /clip <url> <start> <end>."""
    args = context.args
    if not args or len(args) < 3:
        await update.message.reply_text(
            "⚠️ *Usage:* `/clip <URL> <START> <END>`\n\n"
            "_Example:_ `/clip https://youtu.be/aqz-KE-bpKQ 00:10 00:30`",
            parse_mode=ParseMode.MARKDOWN,
        )
        return

    url, start_str, end_str = args[0], args[1], args[2]
    status_msg = await update.message.reply_text("⏳ *Inspecting & queuing clip download...*", parse_mode=ParseMode.MARKDOWN)
    asyncio.create_task(
        execute_telegram_clip_job(update, context, status_msg, url, start_str, end_str, "Clipped Video")
    )


async def mp3_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Command /mp3 <url>."""
    args = context.args
    if not args or len(args) < 1:
        await update.message.reply_text("⚠️ *Usage:* `/mp3 <URL>`", parse_mode=ParseMode.MARKDOWN)
        return

    url = args[0]
    status_msg = await update.message.reply_text("⏳ *Extracting audio stream...*", parse_mode=ParseMode.MARKDOWN)
    job = await job_manager.create_job(url=url, is_clip=False, mode="audio")
    req = DownloadRequest(url=url, media_type="audio", audio_format="mp3", audio_quality="320")

    asyncio.create_task(run_job_and_deliver(update, context, status_msg, job.job_id, req, is_audio=True))


async def start_video_download_task(query, context, url: str, quality: str, title: str):
    """Initiates full video download and delivers to chat."""
    status_msg = await query.message.reply_text(
        f"⚡ *Queued {quality} download:* `{title[:40]}`\nConnecting to stream...",
        parse_mode=ParseMode.MARKDOWN,
    )
    job = await job_manager.create_job(url=url, is_clip=False, mode="video")
    req = DownloadRequest(url=url, media_type="video", video_quality=quality)

    asyncio.create_task(run_job_and_deliver(query, context, status_msg, job.job_id, req, is_audio=False))


async def start_audio_download_task(query, context, url: str, title: str, audio_fmt: str = "mp3"):
    """Initiates audio extraction and delivers to chat."""
    status_msg = await query.message.reply_text(
        f"🎵 *Queued {audio_fmt.upper()} extraction:* `{title[:40]}`\nConnecting to stream...",
        parse_mode=ParseMode.MARKDOWN,
    )
    job = await job_manager.create_job(url=url, is_clip=False, mode="audio")
    req = DownloadRequest(url=url, media_type="audio", audio_format=audio_fmt, audio_quality="320")

    asyncio.create_task(run_job_and_deliver(query, context, status_msg, job.job_id, req, is_audio=True))


async def execute_telegram_clip_job(
    update_or_query,
    context: ContextTypes.DEFAULT_TYPE,
    status_msg,
    url: str,
    start_str: str,
    end_str: str,
    title: str,
):
    """Executes precision segment clipping via FFmpeg and sends video to chat."""
    try:
        st = parse_time_to_seconds(start_str)
        et = parse_time_to_seconds(end_str)
        if et <= st:
            et = st + 10.0

        await status_msg.edit_text(
            f"✂️ *Trimming Segment:* `{format_seconds(st)} ➔ {format_seconds(et)}` ({et-st:.1f}s)\n"
            f"📥 *Status:* Fetching lossless stream...",
            parse_mode=ParseMode.MARKDOWN,
        )

        job = await job_manager.create_job(url=url, is_clip=True, mode="clip")
        clip_req = ClipDownloadRequest(
            url=url,
            segments=[ClipSegment(start=start_str, end=end_str, label="telegram_clip")],
            output_format="mp4",
            video_quality="best",
            mode="accurate",
        )

        await yt_service.execute_clip_download(job.job_id, clip_req)
        job_res = job_manager.get_job(job.job_id)

        if job_res.status == JobStatus.ERROR:
            await status_msg.edit_text(f"❌ *Clip failed:* {job_res.error}", parse_mode=ParseMode.MARKDOWN)
            return

        out_file = storage_service.find_job_output_file(job.job_id)
        if not out_file or not out_file.exists():
            await status_msg.edit_text("❌ *Output file was not found.*", parse_mode=ParseMode.MARKDOWN)
            return

        file_size_mb = out_file.stat().st_size / (1024 * 1024)
        await status_msg.edit_text("🚀 *Uploading clip to Telegram...*", parse_mode=ParseMode.MARKDOWN)

        chat_id = (
            update_or_query.message.chat_id
            if hasattr(update_or_query, "message") and update_or_query.message
            else update_or_query.effective_chat.id
        )

        with open(out_file, "rb") as video_fh:
            await context.bot.send_video(
                chat_id=chat_id,
                video=video_fh,
                caption=f"✂️ *{job_res.title or title}*\n⏱ Segment: `{format_seconds(st)} – {format_seconds(et)}` ({file_size_mb:.1f} MB)",
                supports_streaming=True,
                parse_mode=ParseMode.MARKDOWN,
            )

        await status_msg.delete()
    except Exception as e:
        await status_msg.edit_text(f"❌ *Error:* {str(e)}", parse_mode=ParseMode.MARKDOWN)


async def run_job_and_deliver(
    update_or_query,
    context: ContextTypes.DEFAULT_TYPE,
    status_msg,
    job_id: str,
    req: DownloadRequest,
    is_audio: bool = False,
):
    """Executes standard download and delivers video/audio file into chat."""
    try:
        await yt_service.execute_download(job_id, req)
        job_res = job_manager.get_job(job_id)

        if job_res.status == JobStatus.ERROR:
            await status_msg.edit_text(f"❌ *Download failed:* {job_res.error}", parse_mode=ParseMode.MARKDOWN)
            return

        out_file = storage_service.find_job_output_file(job_id)
        if not out_file or not out_file.exists():
            await status_msg.edit_text("❌ *Output file was not generated.*", parse_mode=ParseMode.MARKDOWN)
            return

        file_size_mb = out_file.stat().st_size / (1024 * 1024)
        chat_id = (
            update_or_query.message.chat_id
            if hasattr(update_or_query, "message") and update_or_query.message
            else update_or_query.effective_chat.id
        )

        await status_msg.edit_text(f"🚀 *Uploading {'Audio' if is_audio else 'Video'} ({file_size_mb:.1f} MB)...*", parse_mode=ParseMode.MARKDOWN)

        with open(out_file, "rb") as media_fh:
            if is_audio:
                await context.bot.send_audio(
                    chat_id=chat_id,
                    audio=media_fh,
                    title=job_res.title or "Audio Track",
                    caption=f"🎵 *{job_res.title}*\n💾 Size: `{file_size_mb:.1f} MB`",
                    parse_mode=ParseMode.MARKDOWN,
                )
            else:
                await context.bot.send_video(
                    chat_id=chat_id,
                    video=media_fh,
                    caption=f"🎬 *{job_res.title}*\n💾 Size: `{file_size_mb:.1f} MB`",
                    supports_streaming=True,
                    parse_mode=ParseMode.MARKDOWN,
                )

        await status_msg.delete()
    except Exception as e:
        await status_msg.edit_text(f"❌ *Delivery error:* {str(e)}", parse_mode=ParseMode.MARKDOWN)


def create_bot_application(token: str) -> Application:
    """Builds and configures python-telegram-bot application."""
    app = Application.builder().token(token).build()

    app.add_handler(CommandHandler("start", start_command))
    app.add_handler(CommandHandler("help", help_command))
    app.add_handler(CommandHandler("clip", clip_command))
    app.add_handler(CommandHandler("mp3", mp3_command))
    app.add_handler(CallbackQueryHandler(handle_callback_query))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, handle_url_message))

    return app


if sys.stdout and hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass


def main():
    token = BOT_TOKEN or (sys.argv[1] if len(sys.argv) > 1 else None)
    if not token:
        print("ERROR: Please provide a Telegram Bot token via TELEGRAM_BOT_TOKEN environment variable.")
        print("Example: set TELEGRAM_BOT_TOKEN=123456:ABC-DEF... && python -m app.telegram_bot")
        sys.exit(1)

    print(f"[Telegram Bot] Starting ClipStream Telegram Bot...")
    bot_app = create_bot_application(token)
    bot_app.run_polling()


if __name__ == "__main__":
    main()
