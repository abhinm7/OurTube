export type VideoKind = "feed" | "reel";

export type StorageBackend = "local" | "cloudinary";

export interface UserProfile {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface VideoComment {
  id: string;
  videoId: string;
  userId: string | null;
  authorName: string;
  authorAvatar: string | null;
  body: string;
  createdAt: string;
  canDelete?: boolean;
}

export interface VideoEngagement {
  likeCount: number;
  liked: boolean;
  commentCount: number;
  comments: VideoComment[];
}

export interface VideoItem {
  id: string;
  title: string;
  description: string;
  kind: VideoKind;
  videoUrl: string;
  thumbnailUrl: string | null;
  duration: number;
  createdAt: string;
  storage: StorageBackend;
  storageKey: string;
  thumbnailKey?: string | null;
  userId?: string | null;
  authorName?: string | null;
  authorAvatar?: string | null;
  likeCount?: number;
  commentCount?: number;
}

export interface StorageStatus {
  backend: StorageBackend;
  label: string;
  maxRecommendedMb: number;
}
