# GouthamFlix

A fast, zero-budget video and short-form streaming platform built with Next.js, Cloudinary, and Neon Postgres.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js `16.4.6` (App Router, Cache Components, Turbopack) |
| UI & Styling | React `19.3.0`, TypeScript `5`, Tailwind CSS `4.3.3` |
| Video Streaming | `hls.js` (HLS `.m3u8` adaptive chunks) + HTML5 Video Range fallback |
| Media Storage & CDN | Cloudinary (direct browser upload + auto thumbnails) or Local Disk |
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
- *(Optional for cloud)* Free accounts on **Cloudinary** and **Neon Postgres**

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

Fill in `.env`:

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
