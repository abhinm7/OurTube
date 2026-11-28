"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { OurTubeLogo } from "@/components/OurTubeLogo";
import { formatDuration, formatRelativeDate } from "@/lib/format";
import type { StorageStatus, VideoItem, VideoKind } from "@/lib/types";

interface AdminDashboardProps {
  initialAuthenticated: boolean;
  initialVideos: VideoItem[];
  storageStatus: StorageStatus;
}

async function inspectVideoFile(
  file: File
): Promise<{ duration: number; thumbnailBlob: Blob | null; previewUrl: string | null }> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    let settled = false;
    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
    };

    const finish = (duration: number, thumbnailBlob: Blob | null) => {
      if (settled) return;
      settled = true;
      const previewUrl = thumbnailBlob
        ? URL.createObjectURL(thumbnailBlob)
        : null;
      cleanup();
      resolve({ duration, thumbnailBlob, previewUrl });
    };

    const timeout = setTimeout(() => {
      finish(Number.isFinite(video.duration) ? video.duration : 0, null);
    }, 6000);

    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const seekTarget = duration > 1.5 ? 1 : Math.max(0, duration * 0.25);
      video.currentTime = seekTarget;
    };

    video.onseeked = () => {
      clearTimeout(timeout);
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      try {
        const width = video.videoWidth || 640;
        const height = video.videoHeight || 360;
        const scale = Math.min(1, 720 / Math.max(width, height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          finish(duration, null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            finish(duration, blob);
          },
          "image/jpeg",
          0.82
        );
      } catch {
        finish(duration, null);
      }
    };

    video.onerror = () => {
      clearTimeout(timeout);
      finish(0, null);
    };
  });
}

function uploadWithProgress(
  url: string,
  formData: FormData,
  onProgress: (percent: number) => void
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      resolve({ status: xhr.status, body: xhr.responseText });
    };
    xhr.onerror = () => {
      reject(new Error("Network error during upload."));
    };
    xhr.send(formData);
  });
}

export function AdminDashboard({
  initialAuthenticated,
  initialVideos,
  storageStatus,
}: AdminDashboardProps) {
  const router = useRouter();

  // Auth state
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Studio state
  const [videos, setVideos] = useState<VideoItem[]>(initialVideos);
  const [filter, setFilter] = useState<"all" | VideoKind>("all");

  // Upload form state
  const [kind, setKind] = useState<VideoKind>("feed");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [duration, setDuration] = useState(0);
  const [thumbnailBlob, setThumbnailBlob] = useState<Blob | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setAuthError(data.error || "Invalid credentials.");
        return;
      }
      setAuthenticated(true);
      const listRes = await fetch("/api/videos");
      if (listRes.ok) {
        const listData = (await listRes.json()) as { videos?: VideoItem[] };
        setVideos(listData.videos ?? []);
      }
      router.refresh();
    } catch {
      setAuthError("Unable to sign in. Please try again.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthenticated(false);
    setEmail("");
    setPassword("");
    router.refresh();
  };

  const handleFileChange = async (file: File | null) => {
    setUploadError(null);
    setUploadSuccess(null);
    if (thumbnailPreview) {
      URL.revokeObjectURL(thumbnailPreview);
      setThumbnailPreview(null);
    }
    setVideoFile(file);
    setThumbnailBlob(null);
    setDuration(0);

    if (!file) return;
    if (!title.trim()) {
      const base = file.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ");
      setTitle(base);
    }

    const meta = await inspectVideoFile(file);
    setDuration(meta.duration);
    setThumbnailBlob(meta.thumbnailBlob);
    setThumbnailPreview(meta.previewUrl);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoFile) {
      setUploadError("Please select a video file.");
      return;
    }
    if (!title.trim()) {
      setUploadError("Please enter a title.");
      return;
    }

    setUploadError(null);
    setUploadSuccess(null);
    setUploadProgress(0);

    try {
      let created: VideoItem | null = null;

      if (storageStatus.backend === "cloudinary") {
        const sigRes = await fetch("/api/admin/upload-signature", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, description, kind, duration }),
        });
        if (!sigRes.ok) {
          const errData = (await sigRes.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errData.error || "Failed to authorize upload.");
        }
        const sig = (await sigRes.json()) as {
          cloudName: string;
          apiKey: string;
          timestamp: number;
          signature: string;
          folder: string;
          tags: string;
          context: string;
        };

        const cloudForm = new FormData();
        cloudForm.append("file", videoFile);
        cloudForm.append("api_key", sig.apiKey);
        cloudForm.append("timestamp", String(sig.timestamp));
        cloudForm.append("signature", sig.signature);
        cloudForm.append("folder", sig.folder);
        cloudForm.append("tags", sig.tags);
        cloudForm.append("context", sig.context);

        const cloudRes = await uploadWithProgress(
          `https://api.cloudinary.com/v1_1/${sig.cloudName}/video/upload`,
          cloudForm,
          setUploadProgress
        );

        if (cloudRes.status < 200 || cloudRes.status >= 300) {
          let detail = `Cloudinary upload failed (${cloudRes.status}).`;
          try {
            const errJson = JSON.parse(cloudRes.body) as {
              error?: { message?: string };
            };
            if (errJson.error?.message) {
              detail = errJson.error.message;
            }
          } catch {
            // Keep fallback message
          }
          throw new Error(detail);
        }

        const cloudJson = JSON.parse(cloudRes.body) as {
          public_id: string;
          secure_url: string;
          created_at?: string;
          duration?: number;
        };

        const regRes = await fetch("/api/videos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            public_id: cloudJson.public_id,
            secure_url: cloudJson.secure_url,
            created_at: cloudJson.created_at,
            duration: cloudJson.duration ?? duration,
            title,
            description,
            kind,
          }),
        });
        if (!regRes.ok) {
          throw new Error("Failed to register uploaded video.");
        }
        const regData = (await regRes.json()) as { video: VideoItem };
        created = regData.video;
      } else {
        const localForm = new FormData();
        localForm.append("video", videoFile);
        localForm.append("title", title.trim());
        localForm.append("description", description.trim());
        localForm.append("kind", kind);
        localForm.append("duration", String(Math.round(duration)));
        if (thumbnailBlob) {
          localForm.append("thumbnail", thumbnailBlob, "thumb.jpg");
        }

        const res = await uploadWithProgress(
          "/api/videos",
          localForm,
          setUploadProgress
        );

        if (res.status < 200 || res.status >= 300) {
          const parsed = JSON.parse(res.body || "{}") as { error?: string };
          throw new Error(parsed.error || "Upload failed.");
        }
        const parsed = JSON.parse(res.body) as { video: VideoItem };
        created = parsed.video;
      }

      if (created) {
        setVideos((prev) => [created!, ...prev]);
      }

      setTitle("");
      setDescription("");
      setVideoFile(null);
      setDuration(0);
      setThumbnailBlob(null);
      if (thumbnailPreview) {
        URL.revokeObjectURL(thumbnailPreview);
        setThumbnailPreview(null);
      }
      setUploadSuccess(
        `Uploaded "${created?.title ?? "video"}" to ${
          kind === "reel" ? "Reels" : "Feed"
        }.`
      );
      router.refresh();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Failed to upload video."
      );
    } finally {
      setUploadProgress(null);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/videos/${id}`, { method: "DELETE" });
      if (res.ok) {
        setVideos((prev) => prev.filter((item) => item.id !== id));
        router.refresh();
      }
    } finally {
      setDeletingId(null);
    }
  };

  if (!authenticated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#050706] px-4 py-12">
        <div className="w-full max-w-sm rounded-2xl border border-emerald-500/20 bg-zinc-950/90 p-7 shadow-2xl backdrop-blur-md">
          <div className="mb-6 flex flex-col items-center text-center">
            <h1 className="flex items-baseline justify-center gap-2 text-xl font-bold text-white">
              <OurTubeLogo size="lg" />
              <span className="text-sm font-medium text-zinc-400">Admin</span>
            </h1>
            <p className="mt-1.5 text-xs text-zinc-400">
              Sign in to upload Feed videos and Reels
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="admin-email"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Email / Username
              </label>
              <input
                id="admin-email"
                type="text"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin"
                className="w-full rounded-xl border border-white/10 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="admin"
                className="w-full rounded-xl border border-white/10 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {authError && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-60"
            >
              {authLoading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div className="mt-5 text-center">
            <Link
              href="/"
              className="text-xs text-zinc-400 transition hover:text-emerald-400"
            >
              ← Return to OurTube
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const filteredVideos =
    filter === "all" ? videos : videos.filter((v) => v.kind === filter);
  const feedCount = videos.filter((v) => v.kind === "feed").length;
  const reelCount = videos.filter((v) => v.kind === "reel").length;

  return (
    <div className="min-h-dvh bg-[#050706] text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-emerald-500/15 bg-[#050706]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center transition-transform hover:scale-[1.03]">
              <span className="flex items-baseline gap-1.5 text-base font-bold text-white">
                <OurTubeLogo />
                <span className="text-xs text-zinc-400 font-normal">Studio</span>
              </span>
            </Link>
            <span className="hidden sm:inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
              {storageStatus.label}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-emerald-400/40 hover:bg-emerald-500/15"
            >
              Feed
            </Link>
            <Link
              href="/reels"
              className="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-emerald-400/40 hover:bg-emerald-500/15"
            >
              Reels
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/20"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-6 sm:px-6 lg:grid-cols-5">
        {/* Upload Form */}
        <section className="lg:col-span-2">
          <div className="rounded-2xl border border-emerald-500/15 bg-zinc-950/80 p-5 shadow-xl">
            <h2 className="text-base font-semibold text-white">Upload Video</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Publish directly to Feed or Reels. Max recommended:{" "}
              {storageStatus.maxRecommendedMb} MB.
            </p>

            <form onSubmit={handleUpload} className="mt-5 space-y-4">
              {/* Target section selector */}
              <div>
                <span className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Destination
                </span>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-black p-1 ring-1 ring-emerald-500/20">
                  <button
                    type="button"
                    onClick={() => setKind("feed")}
                    className={`rounded-lg py-2 text-xs font-semibold transition ${
                      kind === "feed"
                        ? "bg-emerald-500 text-zinc-950 shadow"
                        : "text-zinc-400 hover:text-emerald-300"
                    }`}
                  >
                    Feed Video
                  </button>
                  <button
                    type="button"
                    onClick={() => setKind("reel")}
                    className={`rounded-lg py-2 text-xs font-semibold transition ${
                      kind === "reel"
                        ? "bg-emerald-500 text-zinc-950 shadow"
                        : "text-zinc-400 hover:text-emerald-300"
                    }`}
                  >
                    Reel (Short)
                  </button>
                </div>
              </div>

              {/* Video file picker */}
              <div>
                <label
                  htmlFor="video-file"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Video File
                </label>
                <label
                  htmlFor="video-file"
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-emerald-500/30 bg-black/70 px-4 py-5 text-center transition hover:border-emerald-400/70 hover:bg-black"
                >
                  {thumbnailPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumbnailPreview}
                      alt="Video thumbnail preview"
                      className="mb-3 max-h-36 rounded-lg object-cover ring-1 ring-emerald-500/25"
                    />
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.6}
                      className="mb-2 h-7 w-7 text-emerald-400"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5"
                      />
                    </svg>
                  )}
                  <span className="text-xs font-medium text-zinc-200">
                    {videoFile
                      ? `${videoFile.name} (${(
                          videoFile.size /
                          (1024 * 1024)
                        ).toFixed(1)} MB${
                          duration > 0 ? ` · ${formatDuration(duration)}` : ""
                        })`
                      : "Click to choose MP4, WebM, or MOV"}
                  </span>
                  <input
                    id="video-file"
                    type="file"
                    accept="video/*"
                    onChange={(e) =>
                      void handleFileChange(e.target.files?.[0] ?? null)
                    }
                    className="sr-only"
                  />
                </label>
              </div>

              <div>
                <label
                  htmlFor="video-title"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Title
                </label>
                <input
                  id="video-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter video title"
                  className="w-full rounded-xl border border-white/10 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="video-desc"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Description (optional)
                </label>
                <textarea
                  id="video-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Add context or notes..."
                  className="w-full resize-none rounded-xl border border-white/10 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {uploadProgress !== null && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>Uploading...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full bg-emerald-500 transition-[width] duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {uploadError && (
                <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {uploadError}
                </p>
              )}

              {uploadSuccess && (
                <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                  {uploadSuccess}
                </p>
              )}

              <button
                type="submit"
                disabled={uploadProgress !== null}
                className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                {uploadProgress !== null
                  ? `Uploading (${uploadProgress}%)`
                  : `Publish to ${kind === "reel" ? "Reels" : "Feed"}`}
              </button>
            </form>
          </div>
        </section>

        {/* Uploaded Library */}
        <section className="lg:col-span-3">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-white">
              Uploaded Videos ({videos.length})
            </h2>
            <div className="flex gap-1.5 rounded-xl bg-zinc-950 p-1 ring-1 ring-emerald-500/15">
              {(
                [
                  { id: "all", label: `All (${videos.length})` },
                  { id: "feed", label: `Feed (${feedCount})` },
                  { id: "reel", label: `Reels (${reelCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                    filter === tab.id
                      ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/30"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredVideos.length === 0 ? (
            <div className="rounded-2xl border border-emerald-500/15 bg-zinc-950/50 p-10 text-center text-sm text-zinc-400">
              No videos in this view yet. Upload one from the form on the left.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredVideos.map((video) => (
                <div
                  key={video.id}
                  className="flex flex-col gap-3 rounded-2xl border border-emerald-500/15 bg-zinc-950/70 p-3 sm:flex-row sm:items-center"
                >
                  <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-black ring-1 ring-emerald-500/15 sm:w-40">
                    {video.thumbnailUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={video.thumbnailUrl}
                        alt={video.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <video
                        src={`${video.videoUrl}#t=0.5`}
                        preload="metadata"
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    )}
                    {video.duration > 0 && (
                      <span className="absolute right-1.5 bottom-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                        {formatDuration(video.duration)}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          video.kind === "reel"
                            ? "bg-teal-500/20 text-teal-300 ring-1 ring-teal-500/30"
                            : "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/30"
                        }`}
                      >
                        {video.kind}
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        {formatRelativeDate(video.createdAt)}
                      </span>
                    </div>
                    <h3 className="mt-1 truncate text-sm font-semibold text-white">
                      {video.title}
                    </h3>
                    {video.description && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-zinc-400">
                        {video.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 sm:shrink-0">
                    <Link
                      href={
                        video.kind === "reel" ? "/reels" : `/watch/${video.id}`
                      }
                      className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
                    >
                      Open
                    </Link>
                    <button
                      type="button"
                      disabled={deletingId === video.id}
                      onClick={() => void handleDelete(video.id)}
                      className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
                    >
                      {deletingId === video.id ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
