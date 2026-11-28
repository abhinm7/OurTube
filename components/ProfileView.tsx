"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDuration, formatRelativeDate } from "@/lib/format";
import type {
  StorageStatus,
  UserProfile,
  VideoItem,
  VideoKind,
} from "@/lib/types";
import { inspectVideoFile, uploadVideoAsset } from "@/lib/uploadClient";

interface ProfileViewProps {
  initialUser: UserProfile | null;
  initialVideos: VideoItem[];
  storageStatus: StorageStatus;
}

async function compressAvatar(file: File): Promise<File> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 512;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(url);
            if (!blob) {
              resolve(file);
              return;
            }
            resolve(new File([blob], "avatar.jpg", { type: "image/jpeg" }));
          },
          "image/jpeg",
          0.85
        );
      } catch {
        URL.revokeObjectURL(url);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export function ProfileView({
  initialUser,
  initialVideos,
  storageStatus,
}: ProfileViewProps) {
  const router = useRouter();

  const [user, setUser] = useState<UserProfile | null>(initialUser);
  const [videos, setVideos] = useState<VideoItem[]>(initialVideos);

  // Auth tabs & forms
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Profile actions
  const [avatarUpdating, setAvatarUpdating] = useState(false);
  const [showComposer, setShowComposer] = useState(false);
  const [filter, setFilter] = useState<"all" | VideoKind>("all");

  // Upload composer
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

  const loadMyVideos = async () => {
    const res = await fetch("/api/videos?mine=1");
    if (res.ok) {
      const data = (await res.json()) as { videos?: VideoItem[] };
      setVideos(data.videos ?? []);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: UserProfile;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setAuthError(data.error || "Invalid phone number or password.");
        return;
      }
      setUser(data.user);
      setPassword("");
      await loadMyVideos();
      router.refresh();
    } catch {
      setAuthError("Unable to sign in. Please try again.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const fd = new FormData();
      fd.append("firstName", firstName.trim());
      fd.append("lastName", lastName.trim());
      fd.append("phone", phone.trim());
      fd.append("password", password);
      if (avatarFile) {
        const compact = await compressAvatar(avatarFile);
        fd.append("avatar", compact);
      }

      const res = await fetch("/api/auth/signup", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: UserProfile;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setAuthError(data.error || "Could not create account.");
        return;
      }
      setUser(data.user);
      setVideos([]);
      setPassword("");
      if (avatarPreview) {
        URL.revokeObjectURL(avatarPreview);
        setAvatarPreview(null);
      }
      setAvatarFile(null);
      router.refresh();
    } catch {
      setAuthError("Unable to create account. Please try again.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setVideos([]);
    setShowComposer(false);
    setPassword("");
    router.refresh();
  };

  const handleAvatarChange = async (file: File | null) => {
    if (!file) return;
    setAvatarUpdating(true);
    try {
      const compact = await compressAvatar(file);
      const fd = new FormData();
      fd.append("avatar", compact);
      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        body: fd,
      });
      if (res.ok) {
        const data = (await res.json()) as { user?: UserProfile };
        if (data.user) {
          setUser(data.user);
          router.refresh();
        }
      }
    } finally {
      setAvatarUpdating(false);
    }
  };

  const handleVideoFileChange = async (file: File | null) => {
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

  const handlePostVideo = async (e: React.FormEvent) => {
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
      const created = await uploadVideoAsset({
        backend: storageStatus.backend,
        videoFile,
        title: title.trim(),
        description: description.trim(),
        kind,
        duration,
        thumbnailBlob,
        onProgress: setUploadProgress,
      });

      setVideos((prev) => [created, ...prev]);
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
        `Published "${created.title}" to ${
          kind === "reel" ? "Shorts / Reels" : "Feed"
        }.`
      );
      router.refresh();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Failed to publish video."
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

  if (!user) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <div className="rounded-2xl border border-emerald-500/20 bg-zinc-950/90 p-6 shadow-2xl backdrop-blur-md">
          <div className="mb-5 text-center">
            <h1 className="text-xl font-bold text-white">Your Profile</h1>
            <p className="mt-1 text-xs text-zinc-400">
              Sign in or create an account to post videos &amp; shorts
            </p>
          </div>

          <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-black p-1 ring-1 ring-emerald-500/20">
            <button
              type="button"
              onClick={() => {
                setAuthMode("login");
                setAuthError(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                authMode === "login"
                  ? "bg-emerald-500 text-zinc-950 shadow"
                  : "text-zinc-400 hover:text-emerald-300"
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("signup");
                setAuthError(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                authMode === "signup"
                  ? "bg-emerald-500 text-zinc-950 shadow"
                  : "text-zinc-400 hover:text-emerald-300"
              }`}
            >
              Sign Up
            </button>
          </div>

          {authMode === "login" ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="login-phone"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Phone Number
                </label>
                <input
                  id="login-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter your phone number"
                  className="w-full rounded-xl border border-white/10 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-xl border border-white/10 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {authError && (
                <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                {authLoading ? "Signing in..." : "Login"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignup} className="space-y-4">
              {/* Optional DP picker */}
              <div className="flex flex-col items-center gap-2">
                <label
                  htmlFor="signup-avatar"
                  className="group relative flex h-20 w-20 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-emerald-500/40 bg-black transition hover:border-emerald-400"
                >
                  {avatarPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarPreview}
                      alt="Profile preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center text-zinc-400 group-hover:text-emerald-300">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.7}
                        className="h-6 w-6"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z"
                        />
                      </svg>
                    </div>
                  )}
                  <input
                    id="signup-avatar"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
                      setAvatarFile(file);
                      setAvatarPreview(file ? URL.createObjectURL(file) : null);
                    }}
                    className="sr-only"
                  />
                </label>
                <span className="text-[11px] text-zinc-400">
                  Profile Picture (Optional DP)
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="signup-first"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    First Name
                  </label>
                  <input
                    id="signup-first"
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    className="w-full rounded-xl border border-white/10 bg-black px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="signup-last"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    Second Name
                  </label>
                  <input
                    id="signup-last"
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Second name"
                    className="w-full rounded-xl border border-white/10 bg-black px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="signup-phone"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Phone Number
                </label>
                <input
                  id="signup-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter phone number"
                  className="w-full rounded-xl border border-white/10 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="signup-password"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Password
                </label>
                <input
                  id="signup-password"
                  type="password"
                  required
                  minLength={4}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create password (min 4 chars)"
                  className="w-full rounded-xl border border-white/10 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {authError && (
                <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                {authLoading ? "Creating account..." : "Create Account"}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const initials =
    `${user.firstName[0] ?? ""}${user.lastName[0] ?? ""}`.toUpperCase() || "GF";
  const feedCount = videos.filter((v) => v.kind === "feed").length;
  const reelCount = videos.filter((v) => v.kind === "reel").length;
  const filteredVideos =
    filter === "all" ? videos : videos.filter((v) => v.kind === filter);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      {/* Profile Header Card */}
      <section className="rounded-2xl border border-emerald-500/20 bg-zinc-950/85 p-5 shadow-xl sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <label
              htmlFor="update-avatar"
              title="Change profile picture"
              className="group relative flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-emerald-500/15 ring-2 ring-emerald-500/40"
            >
              {user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatarUrl}
                  alt={`${user.firstName} ${user.lastName}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-2xl font-bold text-emerald-400">
                  {initials}
                </span>
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-[10px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                {avatarUpdating ? "..." : "Edit DP"}
              </span>
              <input
                id="update-avatar"
                type="file"
                accept="image/*"
                disabled={avatarUpdating}
                onChange={(e) =>
                  void handleAvatarChange(e.target.files?.[0] ?? null)
                }
                className="sr-only"
              />
            </label>

            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold text-white sm:text-2xl">
                {user.firstName} {user.lastName}
              </h1>
              <p className="mt-0.5 font-mono text-xs text-zinc-400">
                {user.phone}
              </p>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-300">
                  {feedCount} {feedCount === 1 ? "Video" : "Videos"}
                </span>
                <span className="rounded-full border border-teal-500/25 bg-teal-500/10 px-2.5 py-0.5 text-teal-300">
                  {reelCount} {reelCount === 1 ? "Short" : "Shorts"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowComposer((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d={showComposer ? "M6 18 18 6M6 6l12 12" : "M12 4.5v15m7.5-7.5h-15"}
                />
              </svg>
              {showComposer ? "Close Upload" : "Post New Video / Shorts"}
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-full border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-300 transition hover:bg-red-500/20"
            >
              Sign out
            </button>
          </div>
        </div>
      </section>

      {/* Post New Video / Shorts Composer */}
      {showComposer && (
        <section className="mt-6 rounded-2xl border border-emerald-500/25 bg-zinc-950/90 p-5 shadow-xl sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">
                Post New Video / Shorts
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                Choose whether to publish to Feed or Reels. Max recommended:{" "}
                {storageStatus.maxRecommendedMb} MB.
              </p>
            </div>
          </div>

          <form onSubmit={handlePostVideo} className="space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-black p-1 ring-1 ring-emerald-500/20 sm:max-w-xs">
              <button
                type="button"
                onClick={() => setKind("feed")}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  kind === "feed"
                    ? "bg-emerald-500 text-zinc-950 shadow"
                    : "text-zinc-400 hover:text-emerald-300"
                }`}
              >
                Video (Feed)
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
                Shorts (Reels)
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label
                htmlFor="profile-video-file"
                className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-emerald-500/30 bg-black/70 px-4 py-6 text-center transition hover:border-emerald-400/70"
              >
                {thumbnailPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={thumbnailPreview}
                    alt="Thumbnail preview"
                    className="mb-3 max-h-36 rounded-lg object-cover ring-1 ring-emerald-500/25"
                  />
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.6}
                    className="mb-2 h-8 w-8 text-emerald-400"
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
                    : "Click to select MP4, WebM, or MOV"}
                </span>
                <input
                  id="profile-video-file"
                  type="file"
                  accept="video/*"
                  onChange={(e) =>
                    void handleVideoFileChange(e.target.files?.[0] ?? null)
                  }
                  className="sr-only"
                />
              </label>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="profile-video-title"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    Title
                  </label>
                  <input
                    id="profile-video-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Enter title"
                    className="w-full rounded-xl border border-white/10 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="profile-video-desc"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    Description (optional)
                  </label>
                  <textarea
                    id="profile-video-desc"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Add description..."
                    className="w-full resize-none rounded-xl border border-white/10 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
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
              className="rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-60"
            >
              {uploadProgress !== null
                ? `Uploading (${uploadProgress}%)`
                : `Publish ${kind === "reel" ? "Shorts" : "Video"}`}
            </button>
          </form>
        </section>
      )}

      {/* My Videos Section */}
      <section className="mt-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-white">
            My Videos ({videos.length})
          </h2>
          <div className="flex gap-1.5 rounded-xl bg-zinc-950 p-1 ring-1 ring-emerald-500/15">
            {(
              [
                { id: "all", label: `All (${videos.length})` },
                { id: "feed", label: `Videos (${feedCount})` },
                { id: "reel", label: `Shorts (${reelCount})` },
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
          <div className="rounded-2xl border border-emerald-500/15 bg-zinc-950/60 p-10 text-center">
            <p className="text-sm text-zinc-400">
              You haven&apos;t posted any {filter === "reel" ? "shorts" : "videos"} yet.
            </p>
            <button
              type="button"
              onClick={() => setShowComposer(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
            >
              + Post your first video
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredVideos.map((video) => (
              <div
                key={video.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-emerald-500/15 bg-zinc-950/80"
              >
                <Link
                  href={video.kind === "reel" ? "/reels" : `/watch/${video.id}`}
                  className="group relative aspect-video w-full overflow-hidden bg-black"
                >
                  {video.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={video.thumbnailUrl}
                      alt={video.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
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
                  <span
                    className={`absolute top-2 left-2 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase backdrop-blur-md ${
                      video.kind === "reel"
                        ? "bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/40"
                        : "bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40"
                    }`}
                  >
                    {video.kind === "reel" ? "Shorts" : "Video"}
                  </span>
                  {video.duration > 0 && (
                    <span className="absolute right-2 bottom-2 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                      {formatDuration(video.duration)}
                    </span>
                  )}
                </Link>

                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <h3 className="line-clamp-2 text-sm font-semibold text-white">
                      {video.title}
                    </h3>
                    <p className="mt-1 text-xs text-zinc-400">
                      {formatRelativeDate(video.createdAt)}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                    <Link
                      href={
                        video.kind === "reel" ? "/reels" : `/watch/${video.id}`
                      }
                      className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
                    >
                      Watch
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
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
