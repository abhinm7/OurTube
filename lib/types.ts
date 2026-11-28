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
}

export interface StorageStatus {
  backend: StorageBackend;
  label: string;
  maxRecommendedMb: number;
}
