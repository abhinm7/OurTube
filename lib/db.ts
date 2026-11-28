import { neon } from "@neondatabase/serverless";
import type {
  StorageBackend,
  UserProfile,
  VideoComment,
  VideoEngagement,
  VideoItem,
  VideoKind,
} from "./types";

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
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          first_name TEXT NOT NULL,
          last_name TEXT NOT NULL,
          phone TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          avatar_url TEXT,
          avatar_key TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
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
          user_id TEXT,
          author_name TEXT,
          author_avatar TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`ALTER TABLE videos ADD COLUMN IF NOT EXISTS user_id TEXT`;
      await sql`ALTER TABLE videos ADD COLUMN IF NOT EXISTS author_name TEXT`;
      await sql`ALTER TABLE videos ADD COLUMN IF NOT EXISTS author_avatar TEXT`;
      await sql`
        CREATE TABLE IF NOT EXISTS video_likes (
          video_id TEXT NOT NULL,
          actor_id TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (video_id, actor_id)
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS video_comments (
          id TEXT PRIMARY KEY,
          video_id TEXT NOT NULL,
          user_id TEXT,
          author_name TEXT NOT NULL,
          author_avatar TEXT,
          body TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_videos_kind_created_at
        ON videos (kind, created_at DESC)
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_videos_user_created_at
        ON videos (user_id, created_at DESC)
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_video_comments_video_created_at
        ON video_comments (video_id, created_at DESC)
      `;
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  await schemaPromise;
}

interface UserRow {
  id: string;
  first_name: string;
  last_name: string;
  phone: string;
  password_hash: string;
  avatar_url: string | null;
  avatar_key: string | null;
  created_at: string | Date;
}

export interface StoredUserRecord extends UserProfile {
  passwordHash: string;
  avatarKey: string | null;
}

function mapUserRow(row: UserRow): StoredUserRecord {
  const createdAt =
    row.created_at instanceof Date
      ? row.created_at.toISOString()
      : String(row.created_at);

  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    avatarUrl: row.avatar_url ?? null,
    avatarKey: row.avatar_key ?? null,
    passwordHash: row.password_hash,
    createdAt,
  };
}

export function toPublicUser(user: StoredUserRecord): UserProfile {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt,
  };
}

export async function dbFindUserByPhone(
  phone: string
): Promise<StoredUserRecord | null> {
  await ensureVideosSchema();
  const sql = getSql();
  const rows = (await sql`
    SELECT id, first_name, last_name, phone, password_hash, avatar_url, avatar_key, created_at
    FROM users
    WHERE phone = ${phone}
    LIMIT 1
  `) as UserRow[];
  return rows[0] ? mapUserRow(rows[0]) : null;
}

export async function dbFindUserById(
  id: string
): Promise<StoredUserRecord | null> {
  await ensureVideosSchema();
  const sql = getSql();
  const rows = (await sql`
    SELECT id, first_name, last_name, phone, password_hash, avatar_url, avatar_key, created_at
    FROM users
    WHERE id = ${id}
    LIMIT 1
  `) as UserRow[];
  return rows[0] ? mapUserRow(rows[0]) : null;
}

export async function dbCreateUser(input: {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  passwordHash: string;
  avatarUrl: string | null;
  avatarKey: string | null;
}): Promise<StoredUserRecord> {
  await ensureVideosSchema();
  const sql = getSql();
  const rows = (await sql`
    INSERT INTO users (
      id, first_name, last_name, phone, password_hash, avatar_url, avatar_key
    )
    VALUES (
      ${input.id},
      ${input.firstName},
      ${input.lastName},
      ${input.phone},
      ${input.passwordHash},
      ${input.avatarUrl},
      ${input.avatarKey}
    )
    RETURNING id, first_name, last_name, phone, password_hash, avatar_url, avatar_key, created_at
  `) as UserRow[];

  return mapUserRow(rows[0]);
}

export async function dbUpdateUserAvatar(
  userId: string,
  avatarUrl: string | null,
  avatarKey: string | null
): Promise<StoredUserRecord | null> {
  await ensureVideosSchema();
  const sql = getSql();
  const rows = (await sql`
    UPDATE users
    SET avatar_url = ${avatarUrl}, avatar_key = ${avatarKey}
    WHERE id = ${userId}
    RETURNING id, first_name, last_name, phone, password_hash, avatar_url, avatar_key, created_at
  `) as UserRow[];

  if (rows[0]) {
    await sql`
      UPDATE videos
      SET author_avatar = ${avatarUrl}
      WHERE user_id = ${userId}
    `;
    await sql`
      UPDATE video_comments
      SET author_avatar = ${avatarUrl}
      WHERE user_id = ${userId}
    `;
  }

  return rows[0] ? mapUserRow(rows[0]) : null;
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
  user_id: string | null;
  author_name: string | null;
  author_avatar: string | null;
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
    userId: row.user_id ?? null,
    authorName: row.author_name ?? null,
    authorAvatar: row.author_avatar ?? null,
  };
}

export async function dbListVideos(kind?: VideoKind): Promise<VideoItem[]> {
  await ensureVideosSchema();
  const sql = getSql();
  const rows = kind
    ? ((await sql`
        SELECT id, title, description, kind, video_url, thumbnail_url,
               duration, storage, storage_key, thumbnail_key,
               user_id, author_name, author_avatar, created_at
        FROM videos
        WHERE kind = ${kind}
        ORDER BY created_at DESC
      `) as VideoRow[])
    : ((await sql`
        SELECT id, title, description, kind, video_url, thumbnail_url,
               duration, storage, storage_key, thumbnail_key,
               user_id, author_name, author_avatar, created_at
        FROM videos
        ORDER BY created_at DESC
      `) as VideoRow[]);

  return rows.map(mapRow);
}

export async function dbListVideosPage(params: {
  kind: VideoKind;
  limit: number;
  offset: number;
}): Promise<{ videos: VideoItem[]; total: number }> {
  await ensureVideosSchema();
  const sql = getSql();
  const [rawRows, rawCountRows] = await Promise.all([
    sql`
      SELECT id, title, description, kind, video_url, thumbnail_url,
             duration, storage, storage_key, thumbnail_key,
             user_id, author_name, author_avatar, created_at
      FROM videos
      WHERE kind = ${params.kind}
      ORDER BY created_at DESC
      LIMIT ${params.limit}
      OFFSET ${params.offset}
    `,
    sql`
      SELECT COUNT(*)::int AS total
      FROM videos
      WHERE kind = ${params.kind}
    `,
  ]);

  const rows = rawRows as VideoRow[];
  const countRows = rawCountRows as { total: number }[];

  return {
    videos: rows.map(mapRow),
    total: Number(countRows[0]?.total ?? 0),
  };
}

export async function dbListVideosByUser(userId: string): Promise<VideoItem[]> {
  await ensureVideosSchema();
  const sql = getSql();
  const rows = (await sql`
    SELECT id, title, description, kind, video_url, thumbnail_url,
           duration, storage, storage_key, thumbnail_key,
           user_id, author_name, author_avatar, created_at
    FROM videos
    WHERE user_id = ${userId}
    ORDER BY created_at DESC
  `) as VideoRow[];

  return rows.map(mapRow);
}

export async function dbGetVideoById(id: string): Promise<VideoItem | null> {
  await ensureVideosSchema();
  const sql = getSql();
  const rows = (await sql`
    SELECT id, title, description, kind, video_url, thumbnail_url,
           duration, storage, storage_key, thumbnail_key,
           user_id, author_name, author_avatar, created_at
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
      duration, storage, storage_key, thumbnail_key,
      user_id, author_name, author_avatar, created_at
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
      ${item.userId ?? null},
      ${item.authorName ?? null},
      ${item.authorAvatar ?? null},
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
              duration, storage, storage_key, thumbnail_key,
              user_id, author_name, author_avatar, created_at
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
              duration, storage, storage_key, thumbnail_key,
              user_id, author_name, author_avatar, created_at
  `) as VideoRow[];

  if (rows[0]) {
    await sql`DELETE FROM video_likes WHERE video_id = ${id}`;
    await sql`DELETE FROM video_comments WHERE video_id = ${id}`;
  }

  return rows[0] ? mapRow(rows[0]) : null;
}

interface CommentRow {
  id: string;
  video_id: string;
  user_id: string | null;
  author_name: string;
  author_avatar: string | null;
  body: string;
  created_at: string | Date;
}

function mapCommentRow(
  row: CommentRow,
  viewerUserId?: string | null,
  isAdmin?: boolean
): VideoComment {
  const createdAt =
    row.created_at instanceof Date
      ? row.created_at.toISOString()
      : String(row.created_at);

  return {
    id: row.id,
    videoId: row.video_id,
    userId: row.user_id ?? null,
    authorName: row.author_name,
    authorAvatar: row.author_avatar ?? null,
    body: row.body,
    createdAt,
    canDelete: Boolean(
      isAdmin || (viewerUserId && row.user_id === viewerUserId)
    ),
  };
}

export async function dbGetVideoEngagement(
  videoId: string,
  options?: {
    actorId?: string | null;
    viewerUserId?: string | null;
    isAdmin?: boolean;
  }
): Promise<VideoEngagement> {
  await ensureVideosSchema();
  const sql = getSql();

  const [rawLikeCountRows, rawLikedRows, rawCommentRows] = await Promise.all([
    sql`
      SELECT COUNT(*)::int AS count
      FROM video_likes
      WHERE video_id = ${videoId}
    `,
    options?.actorId
      ? sql`
          SELECT 1 AS ok
          FROM video_likes
          WHERE video_id = ${videoId} AND actor_id = ${options.actorId}
          LIMIT 1
        `
      : Promise.resolve([]),
    sql`
      SELECT id, video_id, user_id, author_name, author_avatar, body, created_at
      FROM video_comments
      WHERE video_id = ${videoId}
      ORDER BY created_at DESC
      LIMIT 100
    `,
  ]);

  const likeCountRows = rawLikeCountRows as { count: number }[];
  const likedRows = rawLikedRows as { ok: number }[];
  const commentRows = rawCommentRows as CommentRow[];

  const comments = commentRows.map((row) =>
    mapCommentRow(row, options?.viewerUserId, options?.isAdmin)
  );

  return {
    likeCount: Number(likeCountRows[0]?.count ?? 0),
    liked: likedRows.length > 0,
    commentCount: comments.length,
    comments,
  };
}

export async function dbToggleVideoLike(
  videoId: string,
  actorId: string
): Promise<{ likeCount: number; liked: boolean }> {
  await ensureVideosSchema();
  const sql = getSql();

  const deleted = (await sql`
    DELETE FROM video_likes
    WHERE video_id = ${videoId} AND actor_id = ${actorId}
    RETURNING video_id
  `) as { video_id: string }[];

  let liked = false;
  if (deleted.length === 0) {
    await sql`
      INSERT INTO video_likes (video_id, actor_id)
      VALUES (${videoId}, ${actorId})
      ON CONFLICT DO NOTHING
    `;
    liked = true;
  }

  const countRows = (await sql`
    SELECT COUNT(*)::int AS count
    FROM video_likes
    WHERE video_id = ${videoId}
  `) as { count: number }[];

  return {
    likeCount: Number(countRows[0]?.count ?? 0),
    liked,
  };
}

export async function dbAddVideoComment(input: {
  id: string;
  videoId: string;
  userId: string | null;
  authorName: string;
  authorAvatar: string | null;
  body: string;
}): Promise<{ comment: VideoComment; commentCount: number }> {
  await ensureVideosSchema();
  const sql = getSql();

  const rows = (await sql`
    INSERT INTO video_comments (id, video_id, user_id, author_name, author_avatar, body)
    VALUES (
      ${input.id},
      ${input.videoId},
      ${input.userId},
      ${input.authorName},
      ${input.authorAvatar},
      ${input.body}
    )
    RETURNING id, video_id, user_id, author_name, author_avatar, body, created_at
  `) as CommentRow[];

  const countRows = (await sql`
    SELECT COUNT(*)::int AS count
    FROM video_comments
    WHERE video_id = ${input.videoId}
  `) as { count: number }[];

  return {
    comment: mapCommentRow(rows[0], input.userId, false),
    commentCount: Number(countRows[0]?.count ?? 1),
  };
}

export async function dbDeleteVideoComment(params: {
  commentId: string;
  videoId: string;
  userId: string | null;
  isAdmin: boolean;
}): Promise<{ deleted: boolean; commentCount: number }> {
  await ensureVideosSchema();
  const sql = getSql();

  const rows = params.isAdmin
    ? ((await sql`
        DELETE FROM video_comments
        WHERE id = ${params.commentId} AND video_id = ${params.videoId}
        RETURNING id
      `) as { id: string }[])
    : params.userId
      ? ((await sql`
          DELETE FROM video_comments
          WHERE id = ${params.commentId}
            AND video_id = ${params.videoId}
            AND user_id = ${params.userId}
          RETURNING id
        `) as { id: string }[])
      : [];

  const countRows = (await sql`
    SELECT COUNT(*)::int AS count
    FROM video_comments
    WHERE video_id = ${params.videoId}
  `) as { count: number }[];

  return {
    deleted: rows.length > 0,
    commentCount: Number(countRows[0]?.count ?? 0),
  };
}
