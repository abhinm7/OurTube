import { neon } from "@neondatabase/serverless";
import type { StorageBackend, VideoItem, VideoKind } from "./types";

let schemaPromise: Promise<void> | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured.");
  }
  return neon(url);
}

export async function ensureVideosSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const sql = getSql();
      await sql`
        CREATE TABLE IF NOT EXISTS videos (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          kind TEXT NOT NULL CHECK (kind IN ('feed', 'reel')),
          video_url TEXT NOT NULL,
          thumbnail_url TEXT,
          duration INTEGER NOT NULL DEFAULT 0,
          storage TEXT NOT NULL DEFAULT 'cloudinary',
          storage_key TEXT NOT NULL,
          thumbnail_key TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_videos_kind_created_at
        ON videos (kind, created_at DESC)
      `;
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  await schemaPromise;
}

interface VideoRow {
  id: string;
  title: string;
  description: string;
  kind: string;
  video_url: string;
  thumbnail_url: string | null;
  duration: number;
  storage: string;
  storage_key: string;
  thumbnail_key: string | null;
  created_at: string | Date;
}

function mapRow(row: VideoRow): VideoItem {
  const createdAt =
    row.created_at instanceof Date
      ? row.created_at.toISOString()
      : String(row.created_at);

  return {
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    kind: row.kind === "reel" ? "reel" : "feed",
    videoUrl: row.video_url,
    thumbnailUrl: row.thumbnail_url ?? null,
    duration: Number(row.duration ?? 0),
    createdAt,
    storage: (row.storage === "local" ? "local" : "cloudinary") as StorageBackend,
    storageKey: row.storage_key,
    thumbnailKey: row.thumbnail_key ?? null,
  };
}

export async function dbListVideos(kind?: VideoKind): Promise<VideoItem[]> {
  await ensureVideosSchema();
  const sql = getSql();
  const rows = kind
    ? ((await sql`
        SELECT id, title, description, kind, video_url, thumbnail_url,
               duration, storage, storage_key, thumbnail_key, created_at
        FROM videos
        WHERE kind = ${kind}
        ORDER BY created_at DESC
      `) as VideoRow[])
    : ((await sql`
        SELECT id, title, description, kind, video_url, thumbnail_url,
               duration, storage, storage_key, thumbnail_key, created_at
        FROM videos
        ORDER BY created_at DESC
      `) as VideoRow[]);

  return rows.map(mapRow);
}

export async function dbGetVideoById(id: string): Promise<VideoItem | null> {
  await ensureVideosSchema();
  const sql = getSql();
  const rows = (await sql`
    SELECT id, title, description, kind, video_url, thumbnail_url,
           duration, storage, storage_key, thumbnail_key, created_at
    FROM videos
    WHERE id = ${id}
    LIMIT 1
  `) as VideoRow[];

  return rows[0] ? mapRow(rows[0]) : null;
}

export async function dbInsertVideo(item: VideoItem): Promise<VideoItem> {
  await ensureVideosSchema();
  const sql = getSql();
  const rows = (await sql`
    INSERT INTO videos (
      id, title, description, kind, video_url, thumbnail_url,
      duration, storage, storage_key, thumbnail_key, created_at
    )
    VALUES (
      ${item.id},
      ${item.title},
      ${item.description},
      ${item.kind},
      ${item.videoUrl},
      ${item.thumbnailUrl},
      ${Math.round(item.duration || 0)},
      ${item.storage},
      ${item.storageKey},
      ${item.thumbnailKey ?? null},
      ${item.createdAt}
    )
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title,
      description = EXCLUDED.description,
      kind = EXCLUDED.kind,
      video_url = EXCLUDED.video_url,
      thumbnail_url = EXCLUDED.thumbnail_url,
      duration = EXCLUDED.duration
    RETURNING id, title, description, kind, video_url, thumbnail_url,
              duration, storage, storage_key, thumbnail_key, created_at
  `) as VideoRow[];

  return rows[0] ? mapRow(rows[0]) : item;
}

export async function dbDeleteVideo(id: string): Promise<VideoItem | null> {
  await ensureVideosSchema();
  const sql = getSql();
  const rows = (await sql`
    DELETE FROM videos
    WHERE id = ${id}
    RETURNING id, title, description, kind, video_url, thumbnail_url,
              duration, storage, storage_key, thumbnail_key, created_at
  `) as VideoRow[];

  return rows[0] ? mapRow(rows[0]) : null;
}
