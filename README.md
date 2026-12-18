# QuoteForge

Personal offline-first Windows desktop studio for creating aesthetic quote cards and animated MP4 reels (Electron + React + TypeScript + Tailwind + SQLite + Konva + bundled FFmpeg).

## Features
- **Dashboard**: Library & export stats, quick actions, and recent exports strip.
- **Quote Library**: Full CRUD, multi-language (English, Urdu, Hindi, Hinglish, Roman Urdu), color-coded tags, duplicate detection, bulk paste with preview, `.txt`/`.csv`/`.json` import & export, AI Quote Generator (1–100 quotes), and AI rewrite/shorten/poetic/translate.
- **Card Editor**: Interactive Konva canvas, zoom/pan/fit, safe-zone & snap-to-center guides, 50-step undo/redo, layer manager, 28+ built-in fonts (Playfair Display, Cormorant Garamond, Lora, Noto Nastaliq Urdu, Devanagari, scripts) + custom `.ttf`/`.otf` upload, RTL support, auto-fit & smart line break, **word-click Highlight System** + AI auto-highlight, 21 SVG gold ornaments + dividers, overlays, brand watermark (`— Khamosh Alfaaz ✒ —`), readability contrast checker, and style randomizer.
- **Background Engine**: 20 built-in offline backgrounds, folder/tag organization, drag & drop + folder import, and AI Background Generator (42 prompt templates, Gemini Imagen or free Pollinations AI).
- **Templates**: 12 built-in studio presets + custom `.qft` import/export.
- **Batch Export**: Multi-quote, multi-size, PNG/JPG/WEBP, 1x/2x scale, pause/resume/cancel/retry, naming patterns, and captions CSV export.
- **Reel / Video Maker**: Bundled `ffmpeg-static` H.264 MP4 rendering, Ken Burns zoom/pan/parallax, text animations, particles, music trim/fade/loop, and Windows TTS voiceover.
- **Caption & Hashtag Generator**: AI captions & hashtags with brand voice and banned words.
- **Content Planner**: Month/week calendar, drag-and-drop scheduling, streak tracking, auto-fill week, native desktop notifications, and CSV export.
- **One-Click Daily Pack**: Generates/picks N quotes, renders cards (and optional reels), writes captions CSV, adds to Gallery & Planner, with automatic offline fallback when no API key is present.
- **Gallery & Settings**: Re-open any export in Editor, copy to clipboard, drag-out to other apps, encrypted local API keys, custom fonts, and one-click `.zip` backup & restore.

## Setup & Run (Development)

```bash
npm install --ignore-scripts
node node_modules/electron/install.js
node node_modules/ffmpeg-static/install.js
cd node_modules/better-sqlite3 && npx prebuild-install -r electron -t 33.2.0 && cd ../..
npm run dev
```

## Build Windows Installer (`QuoteForge-Setup.exe`)

```bash
npm run build:win
```

The NSIS installer will be output to `release/QuoteForge-Setup.exe`.

## Tests

```bash
npm test
npm run smoke
```

## Adding API Keys & Custom Fonts
- **API Keys**: Open **Settings → AI Providers**, paste your Google Gemini API key, click **Test**, and click **Save Settings**. Keys are encrypted locally via Electron `safeStorage` / AES-256-GCM. Pollinations image generation works free without any key.
- **Custom Fonts**: Open **Settings → Custom Fonts → Install .ttf / .otf** (or click **Upload .ttf/.otf** directly inside the Card Editor's Text tab).
