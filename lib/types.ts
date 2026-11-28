export type VideoKind = "feed" | "reel";

export type StorageBackend = "local" | "cloudinary";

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
}

export interface StorageStatus {
  backend: StorageBackend;
  label: string;
  maxRecommendedMb: number;
}
