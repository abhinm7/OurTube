import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {
  dbDeleteVideo,
  dbGetVideoById,
  dbInsertVideo,
  dbListVideos,
  dbListVideosByUser,
  dbListVideosPage,
  isDatabaseConfigured,
} from "./db";
import { getHlsStreamUrl } from "./stream";
import type { StorageBackend, StorageStatus, VideoItem, VideoKind } from "./types";

const DATA_DIR = path.join(process.cwd(), ".ourtube-data");
const MEDIA_DIR = path.join(DATA_DIR, "media");
const CATALOG_PATH = path.join(DATA_DIR, "videos.json");

let writeQueue: Promise<unknown> = Promise.resolve();

function getCloudinaryConfig() {
  const cloudName =
    process.env.CLOUDINARY_CLOUD_NAME ||
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret };
  }
  return null;
}

export function getStorageBackend(): StorageBackend {
  return getCloudinaryConfig() ? "cloudinary" : "local";
}

export function getStorageStatus(): StorageStatus {
  const backend = getStorageBackend();
  const hasDb = isDatabaseConfigured();
  if (backend === "cloudinary") {
    return {
      backend: "cloudinary",
      label: hasDb
        ? "Cloudinary CDN + Neon Postgres"
        : "Cloudinary CDN (Free Tier)",
      maxRecommendedMb: 100,
    };
  }
  return {
    backend: "local",
    label: hasDb
      ? "Local Disk + Neon Postgres"
      : "Local Disk Storage (Dev)",
    maxRecommendedMb: 250,
  };
}

async function ensureLocalDirs(): Promise<void> {
  await fs.mkdir(MEDIA_DIR, { recursive: true });
}

export function getLocalMediaPath(filename: string): string | null {
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    return null;
  }
  return path.join(MEDIA_DIR, filename);
}

async function readLocalCatalog(): Promise<VideoItem[]> {
  try {
    const raw = await fs.readFile(CATALOG_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VideoItem[]) : [];
  } catch {
    return [];
  }
}

async function writeLocalCatalog(items: VideoItem[]): Promise<void> {
  await ensureLocalDirs();
  await fs.writeFile(CATALOG_PATH, JSON.stringify(items, null, 2), "utf-8");
}

function enqueueCatalogWrite<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.catch(() => undefined);
  return next;
}

function tryDecode(value: string | undefined): string {
  if (!value) return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function optimizeCloudinaryUrl(secureUrl: string): string {
  // Keep direct MP4 delivery without on-the-fly transcoding params so
  // Cloudinary serves Accept-Ranges: bytes and Content-Length for instant seeking.
  return secureUrl.replace("/video/upload/f_auto,q_auto/", "/video/upload/");
}

function cloudinaryThumbnailUrl(cloudName: string, publicId: string): string {
  return `https://res.cloudinary.com/${cloudName}/video/upload/so_1,w_720,c_fill,f_jpg,q_auto/${publicId}.jpg`;
}

function cloudinaryAvatarUrl(cloudName: string, publicId: string): string {
  return `https://res.cloudinary.com/${cloudName}/image/upload/w_256,h_256,c_fill,g_face,f_auto,q_auto/${publicId}`;
}

interface CloudinaryResource {
  public_id: string;
  secure_url: string;
  created_at: string;
  duration?: number;
  tags?: string[];
  context?: {
    custom?: Record<string, string>;
  };
}

function mapCloudinaryResource(
  resource: CloudinaryResource,
  cloudName: string
): VideoItem {
  const custom = resource.context?.custom ?? {};
  const kindRaw = tryDecode(custom.kind);
  const kind: VideoKind =
    kindRaw === "reel" || resource.tags?.includes("reel") ? "reel" : "feed";
  const parsedDuration = Number(tryDecode(custom.duration));
  const duration = Number.isFinite(parsedDuration)
    ? parsedDuration
    : resource.duration ?? 0;

  return {
    id: Buffer.from(resource.public_id, "utf-8").toString("base64url"),
    title: tryDecode(custom.title) || "Untitled Video",
    description: tryDecode(custom.description) || "",
    kind,
    videoUrl: optimizeCloudinaryUrl(resource.secure_url),
    thumbnailUrl: cloudinaryThumbnailUrl(cloudName, resource.public_id),
    duration,
    createdAt: resource.created_at,
    storage: "cloudinary",
    storageKey: resource.public_id,
    thumbnailKey: null,
    userId: null,
    authorName: null,
    authorAvatar: null,
  };
}

export async function listCloudinaryVideos(): Promise<VideoItem[]> {
  const cloud = getCloudinaryConfig();
  if (!cloud) return [];

  const auth = Buffer.from(`${cloud.apiKey}:${cloud.apiSecret}`).toString(
    "base64"
  );
  const url = `https://api.cloudinary.com/v1_1/${cloud.cloudName}/resources/video/tags/ourtube?context=true&tags=true&max_results=100`;
  const res = await fetch(url, {
    headers: { Authorization: `Basic ${auth}` },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch Cloudinary videos (${res.status})`);
  }
  const data = (await res.json()) as { resources?: CloudinaryResource[] };
  return (data.resources ?? []).map((r) =>
    mapCloudinaryResource(r, cloud.cloudName)
  );
}

export async function listVideos(kind?: VideoKind): Promise<VideoItem[]> {
  if (isDatabaseConfigured()) {
    return dbListVideos(kind);
  }

  const cloud = getCloudinaryConfig();
  const items = cloud
    ? await listCloudinaryVideos()
    : await readLocalCatalog();

  const filtered = kind ? items.filter((item) => item.kind === kind) : items;
  return filtered.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function listVideosByUser(userId: string): Promise<VideoItem[]> {
  if (isDatabaseConfigured()) {
    return dbListVideosByUser(userId);
  }
  const items = await listVideos();
  return items.filter((item) => item.userId === userId);
}

export async function listReelsPage(params: {
  offset?: number;
  limit?: number;
}): Promise<{ videos: VideoItem[]; total: number; nextOffset: number }> {
  const limit = Math.min(10, Math.max(1, Math.floor(params.limit ?? 3)));
  const rawOffset = Math.max(0, Math.floor(params.offset ?? 0));

  if (isDatabaseConfigured()) {
    const first = await dbListVideosPage({
      kind: "reel",
      limit,
      offset: 0,
    });
    const total = first.total;
    if (total === 0) {
      return { videos: [], total: 0, nextOffset: 0 };
    }

    const start = rawOffset % total;
    const primary =
      start === 0
        ? first.videos
        : (await dbListVideosPage({ kind: "reel", limit, offset: start }))
            .videos;

    let combined = primary;
    if (combined.length < limit && total > combined.length) {
      const remaining = Math.min(limit - combined.length, total - combined.length);
      const wrap = await dbListVideosPage({
        kind: "reel",
        limit: remaining,
        offset: 0,
      });
      combined = [...combined, ...wrap.videos];
    }

    return {
      videos: combined,
      total,
      nextOffset: (start + combined.length) % total,
    };
  }

  const all = await listVideos("reel");
  const total = all.length;
  if (total === 0) {
    return { videos: [], total: 0, nextOffset: 0 };
  }
  const start = rawOffset % total;
  const count = Math.min(limit, total);
  const videos: VideoItem[] = [];
  for (let i = 0; i < count; i++) {
    videos.push(all[(start + i) % total]);
  }
  return {
    videos,
    total,
    nextOffset: (start + count) % total,
  };
}

export async function getVideoById(id: string): Promise<VideoItem | null> {
  if (isDatabaseConfigured()) {
    return dbGetVideoById(id);
  }

  const cloud = getCloudinaryConfig();
  if (cloud) {
    const videos = await listVideos();
    return videos.find((v) => v.id === id) ?? null;
  }
  const items = await readLocalCatalog();
  return items.find((v) => v.id === id) ?? null;
}

export async function saveAvatarImage(
  file: File
): Promise<{ avatarUrl: string; avatarKey: string }> {
  const cloud = getCloudinaryConfig();
  if (cloud) {
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "ourtube/avatars";
    const toSign = `folder=${folder}&timestamp=${timestamp}${cloud.apiSecret}`;
    const signature = crypto.createHash("sha1").update(toSign).digest("hex");

    const form = new FormData();
    form.append("file", file);
    form.append("api_key", cloud.apiKey);
    form.append("timestamp", String(timestamp));
    form.append("signature", signature);
    form.append("folder", folder);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cloud.cloudName}/image/upload`,
      { method: "POST", body: form }
    );
    if (!res.ok) {
      throw new Error("Failed to upload profile picture.");
    }
    const json = (await res.json()) as {
      public_id: string;
      secure_url: string;
    };
    return {
      avatarUrl: cloudinaryAvatarUrl(cloud.cloudName, json.public_id),
      avatarKey: json.public_id,
    };
  }

  await ensureLocalDirs();
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  const rawExt = path.extname(file.name || "").toLowerCase();
  const safeExt = /^[.][a-z0-9]{1,6}$/.test(rawExt) ? rawExt : ".jpg";
  const filename = `avatar-${id}${safeExt}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(MEDIA_DIR, filename), bytes);
  return {
    avatarUrl: `/api/media/${filename}`,
    avatarKey: filename,
  };
}

export async function saveLocalVideo(params: {
  title: string;
  description: string;
  kind: VideoKind;
  duration: number;
  videoFile: File;
  thumbnailFile?: File | null;
  userId?: string | null;
  authorName?: string | null;
  authorAvatar?: string | null;
}): Promise<VideoItem> {
  await ensureLocalDirs();

  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  const rawExt = path.extname(params.videoFile.name || "").toLowerCase();
  const safeExt = /^[.][a-z0-9]{1,8}$/.test(rawExt) ? rawExt : ".mp4";
  const videoFilename = `${id}${safeExt}`;
  const videoPath = path.join(MEDIA_DIR, videoFilename);

  const videoBytes = Buffer.from(await params.videoFile.arrayBuffer());
  await fs.writeFile(videoPath, videoBytes);

  let thumbnailFilename: string | null = null;
  if (params.thumbnailFile && params.thumbnailFile.size > 0) {
    const thumbExtRaw = path
      .extname(params.thumbnailFile.name || "")
      .toLowerCase();
    const safeThumbExt = /^[.][a-z0-9]{1,6}$/.test(thumbExtRaw)
      ? thumbExtRaw
      : ".jpg";
    thumbnailFilename = `${id}-thumb${safeThumbExt}`;
    const thumbPath = path.join(MEDIA_DIR, thumbnailFilename);
    const thumbBytes = Buffer.from(await params.thumbnailFile.arrayBuffer());
    await fs.writeFile(thumbPath, thumbBytes);
  }

  const item: VideoItem = {
    id,
    title: params.title.trim() || "Untitled Video",
    description: params.description.trim(),
    kind: params.kind,
    videoUrl: `/api/media/${videoFilename}`,
    thumbnailUrl: thumbnailFilename ? `/api/media/${thumbnailFilename}` : null,
    duration: Number.isFinite(params.duration) ? params.duration : 0,
    createdAt: new Date().toISOString(),
    storage: "local",
    storageKey: videoFilename,
    thumbnailKey: thumbnailFilename,
    userId: params.userId ?? null,
    authorName: params.authorName ?? null,
    authorAvatar: params.authorAvatar ?? null,
  };

  if (isDatabaseConfigured()) {
    return dbInsertVideo(item);
  }

  await enqueueCatalogWrite(async () => {
    const current = await readLocalCatalog();
    current.unshift(item);
    await writeLocalCatalog(current);
  });

  return item;
}

export function createCloudinaryUploadSignature(params: {
  title: string;
  description: string;
  kind: VideoKind;
  duration: number;
}) {
  const cloud = getCloudinaryConfig();
  if (!cloud) {
    throw new Error("Cloudinary environment variables are not configured.");
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const context = [
    `title=${encodeURIComponent(params.title.trim() || "Untitled Video")}`,
    `description=${encodeURIComponent(params.description.trim())}`,
    `kind=${encodeURIComponent(params.kind)}`,
    `duration=${encodeURIComponent(String(Math.round(params.duration || 0)))}`,
  ].join("|");

  const folder = "ourtube";
  const tags = `ourtube,${params.kind}`;

  const signParams: Record<string, string | number> = {
    context,
    folder,
    tags,
    timestamp,
  };

  const toSign =
    Object.keys(signParams)
      .sort()
      .map((key) => `${key}=${signParams[key]}`)
      .join("&") + cloud.apiSecret;

  const signature = crypto.createHash("sha1").update(toSign).digest("hex");

  return {
    cloudName: cloud.cloudName,
    apiKey: cloud.apiKey,
    timestamp,
    signature,
    folder,
    tags,
    context,
  };
}

export async function saveCloudinaryVideo(payload: {
  public_id: string;
  secure_url: string;
  created_at?: string;
  duration?: number;
  title: string;
  description: string;
  kind: VideoKind;
  userId?: string | null;
  authorName?: string | null;
  authorAvatar?: string | null;
}): Promise<VideoItem> {
  const cloud = getCloudinaryConfig();
  const cloudName = cloud?.cloudName ?? "";
  const item: VideoItem = {
    id: Buffer.from(payload.public_id, "utf-8").toString("base64url"),
    title: payload.title.trim() || "Untitled Video",
    description: payload.description.trim(),
    kind: payload.kind,
    videoUrl: optimizeCloudinaryUrl(payload.secure_url),
    thumbnailUrl: cloudName
      ? cloudinaryThumbnailUrl(cloudName, payload.public_id)
      : null,
    duration: payload.duration ?? 0,
    createdAt: payload.created_at || new Date().toISOString(),
    storage: "cloudinary",
    storageKey: payload.public_id,
    thumbnailKey: null,
    userId: payload.userId ?? null,
    authorName: payload.authorName ?? null,
    authorAvatar: payload.authorAvatar ?? null,
  };

  const hlsUrl = getHlsStreamUrl(item.videoUrl);
  if (hlsUrl) {
    // Warm up Cloudinary HLS segmentation in the background so first play is instant
    void fetch(hlsUrl).catch(() => undefined);
  }

  if (isDatabaseConfigured()) {
    return dbInsertVideo(item);
  }

  return item;
}

async function destroyCloudinaryAsset(
  publicId: string,
  resourceType: "video" | "image" = "video"
): Promise<boolean> {
  const cloud = getCloudinaryConfig();
  if (!cloud || !publicId) return false;

  const timestamp = Math.floor(Date.now() / 1000);
  const toSign = `public_id=${publicId}&timestamp=${timestamp}${cloud.apiSecret}`;
  const signature = crypto.createHash("sha1").update(toSign).digest("hex");

  const form = new URLSearchParams();
  form.set("public_id", publicId);
  form.set("timestamp", String(timestamp));
  form.set("api_key", cloud.apiKey);
  form.set("signature", signature);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloud.cloudName}/${resourceType}/destroy`,
    {
      method: "POST",
      body: form,
    }
  );
  if (!res.ok) return false;
  const json = (await res.json()) as { result?: string };
  return json.result === "ok" || json.result === "not found";
}

export async function deleteAvatarAsset(avatarKey: string | null | undefined) {
  if (!avatarKey) return;
  if (getCloudinaryConfig()) {
    await destroyCloudinaryAsset(avatarKey, "image").catch(() => false);
  } else {
    const filePath = getLocalMediaPath(avatarKey);
    if (filePath) {
      await fs.unlink(filePath).catch(() => undefined);
    }
  }
}

async function deleteLocalFiles(storageKey: string, thumbnailKey?: string | null) {
  const videoFile = getLocalMediaPath(storageKey);
  if (videoFile) {
    await fs.unlink(videoFile).catch(() => undefined);
  }
  if (thumbnailKey) {
    const thumbFile = getLocalMediaPath(thumbnailKey);
    if (thumbFile) {
      await fs.unlink(thumbFile).catch(() => undefined);
    }
  }
}

export async function deleteVideoById(id: string): Promise<boolean> {
  if (isDatabaseConfigured()) {
    const deleted = await dbDeleteVideo(id);
    if (!deleted) return false;

    if (deleted.storage === "cloudinary") {
      await destroyCloudinaryAsset(deleted.storageKey, "video").catch(() => false);
    } else {
      await deleteLocalFiles(deleted.storageKey, deleted.thumbnailKey);
    }
    return true;
  }

  const cloud = getCloudinaryConfig();
  if (cloud) {
    let publicId: string;
    try {
      publicId = Buffer.from(id, "base64url").toString("utf-8");
    } catch {
      return false;
    }
    return destroyCloudinaryAsset(publicId, "video");
  }

  return enqueueCatalogWrite(async () => {
    const items = await readLocalCatalog();
    const target = items.find((item) => item.id === id);
    if (!target) return false;

    const next = items.filter((item) => item.id !== id);
    await writeLocalCatalog(next);
    await deleteLocalFiles(target.storageKey, target.thumbnailKey);
    return true;
  });
}
