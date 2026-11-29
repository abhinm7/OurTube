# GouthamFlix

A fast, zero-budget video and short-form streaming platform built with Next.js, Cloudinary, and Neon Postgres. It combines a YouTube-style **Feed** & **Watch** player with a TikTok/Shorts-style infinite **Reels** viewer, **Profile** creator accounts, and an **Admin** studio.

---

## What It Does

- **Feed (`/`)** — Responsive grid of uploaded videos ordered newest-first with auto-generated thumbnails, durations, creator avatars, and quick share links.
- **Custom Watch Player (`/watch/[id]`)** — Auto-plays on open with translucent **Play/Pause**, **-10s / +10s** skip buttons, scrubbable progress bar, **Fullscreen**, a **transparent loading spinner**, and **3-second inactivity auto-hide**.
- **Infinite Shorts / Reels (`/reels`, `/reels/[id]`)** — Vertical snap-scrolling short videos loaded **3 at a time** that loop seamlessly back to the start when reaching the end, with mute/unmute, tap-to-pause, and swipe/arrow navigation.
- **10-Second Chunked Streaming** — Uses Cloudinary HLS (`sp_auto` `.m3u8`) via `hls.js` (~10s forward buffer) for instant startup and smooth seeking, with automatic fallback to HTTP `206` byte-range MP4 streaming.
- **Likes, Comments & Rich Share Previews** — YouTube-style like toggles and comments on both Feed videos and Reels, plus a **Share** dialog (Copy Link + WhatsApp) backed by dynamic OpenGraph/Twitter tags (`og:image`, `og:title`, `og:description`).
- **Profile (`/profile`)** — Sign up / Login with **Phone Number + Password**, **First & Second Name**, and optional **Profile Picture (DP)**; manage **My Videos** and publish new **Videos / Shorts**.
- **Admin Studio (`/admin`)** — Protected dashboard (default credentials: `admin` / `admin`) to upload and delete Feed videos or Reels.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js `16.4.6` (App Router, Cache Components, Turbopack) |
| UI & Styling | React `19.3.0`, TypeScript `5`, Tailwind CSS `4.3.3` |
| Video Streaming | `hls.js` (HLS `.m3u8` adaptive chunks) + HTML5 Video Range fallback |
| Media Storage & CDN | Cloudinary (Free Tier direct browser upload + auto thumbnails) or Local Disk |
| Database | Neon Serverless Postgres (`@neondatabase/serverless`) |
| Auth | Signed `HttpOnly` HMAC-SHA256 cookies + `scrypt` password hashing (`node:crypto`) |

---

## Architecture

```text
Browser (Client)
  ├── Direct Video Upload ──────────────────────► Cloudinary CDN (MP4 + HLS .m3u8 + Thumbnails)
  ├── HLS ~10s Chunk Playback (hls.js) ◄───────── Cloudinary CDN (or /api/media/[filename] locally)
  └── Auth, Metadata, Likes & Comments ─────────► Next.js Route Handlers / Server Components
                                                        │
                                                        ▼
                                                  Neon Postgres
                                       (users, videos, video_likes, video_comments)
```

### How It Works
1. **Direct-to-Storage Uploads:** Large videos upload straight from the browser to Cloudinary using a short-lived signature from `POST /api/admin/upload-signature`, bypassing Vercel's 4.5 MB serverless body limit. Locally without Cloudinary keys, files save to `.ourtube-data/media/` and stream via HTTP `206 Partial Content` byte-range responses.
2. **Database-Backed Catalog & Engagement:** `lib/db.ts` auto-creates the `users`, `videos`, `video_likes`, and `video_comments` tables in Neon Postgres on first request (no manual migration step needed).
3. **Shareable Link Previews:** `/watch/[id]` and `/reels/[id]` use `generateMetadata` (`lib/metadata.ts`) to render `og:title`, `og:description`, and Cloudinary JPEG `og:image` tags so WhatsApp and social apps display rich video cards.

### Project Structure

```text
app/
  page.tsx                        # Feed page
  reels/page.tsx                  # Infinite 3-by-3 Reels feed
  reels/[id]/page.tsx             # Direct shareable Reel route + OG metadata
  watch/[id]/page.tsx             # Watch player + Up Next + OG metadata
  profile/page.tsx                # User Login/Sign Up, My Videos & Post UI
  admin/page.tsx                  # Admin Studio (/admin)
  api/
    auth/{login,signup,logout}/   # User authentication endpoints
    profile/avatar/               # Profile picture (DP) update endpoint
    admin/{login,logout,upload-signature}/
    videos/                       # Video catalog + [id]/{like,comments,engage}
    reels/                        # Paginated 3-by-3 wrapping Reels endpoint
    media/[filename]/             # Local HTTP Range media streaming
components/
  AppShell.tsx                    # Top navbar + 3-tab bottom nav (Feed, Reels, Profile)
  OurTubeLogo.tsx                 # GouthamFlix Netflix-style wordmark
  FeedGrid.tsx                    # Feed grid cards
  VideoPlayer.tsx                 # Custom player (-10s/+10s, 3s auto-hide, spinner)
  ReelsPlayer.tsx                 # Infinite vertical Reels player + comments drawer
  WatchEngagement.tsx             # Watch page Like, Share & Comments section
  ShareButton.tsx                 # Copy Link & WhatsApp share modal
  ProfileView.tsx                 # Profile auth, DP upload, My Videos & Post composer
  AdminDashboard.tsx              # Admin login, upload & library manager
lib/
  db.ts                           # Neon Postgres schema & queries
  storage.ts                      # Cloudinary + Local storage adapter
  auth.ts                         # scrypt hashing & HMAC cookie sessions
  stream.ts & hlsClient.ts        # Cloudinary HLS URL builder & hls.js attachment
  uploadClient.ts                 # Client thumbnail extraction & progress upload
  metadata.ts                     # Dynamic OpenGraph / Twitter metadata builder
```

---

## Project Setup Guide

### 1. Prerequisites
- **Node.js 20+** and **npm**
- *(Optional for cloud/Vercel)* Free accounts on **Cloudinary** and **Neon Postgres**

### 2. Clone & Install

```bash
git clone https://github.com/abhinm7/OurTube.git
cd OurTube
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Fill in `.env` based on your setup:

```env
# Admin login (/admin)
ADMIN_EMAIL=admin
ADMIN_PASSWORD=admin
ADMIN_SECRET=change-this-to-a-long-random-secret

# Cloudinary (leave empty to use local disk storage in .ourtube-data/)
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Neon Postgres (required for Profile accounts, Likes & Comments)
DATABASE_URL=postgresql://user:password@host/neondb?sslmode=require
```

> **Note:** For Cloudinary uploads, make sure your Cloudinary account email is verified and your API key has **Admin / Master Admin** permissions (**Settings → API Keys**).

### 4. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000):
- **Feed:** `http://localhost:3000`
- **Reels:** `http://localhost:3000/reels`
- **Profile:** `http://localhost:3000/profile`
- **Admin Studio:** `http://localhost:3000/admin` (`admin` / `admin`)

### 5. Build & Lint Check

```bash
npm run lint
npm run build
```

### 6. Deploy on Vercel

1. Push the repository to GitHub and import it in **Vercel**.
2. Add the environment variables from `.env` under **Project Settings → Environment Variables**.
3. Deploy — Neon tables initialize automatically on the first request.
