"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ShareButton } from "@/components/ShareButton";
import { formatRelativeDate } from "@/lib/format";
import { attachVideoStream } from "@/lib/hlsClient";
import type { VideoComment, VideoEngagement, VideoItem } from "@/lib/types";

function ReelCard({
  video,
  isActive,
  isMuted,
  onToggleMute,
  engagement,
  onEngagementChange,
  isLoggedIn,
}: {
  video: VideoItem;
  isActive: boolean;
  isMuted: boolean;
  onToggleMute: (forceUnmute?: boolean) => void;
  engagement?: VideoEngagement;
  onEngagementChange: (videoId: string, next: VideoEngagement) => void;
  isLoggedIn: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [blockedUnmuted, setBlockedUnmuted] = useState(false);

  // Comments sheet state
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentBody, setCommentBody] = useState("");
  const [guestName, setGuestName] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [liking, setLiking] = useState(false);

  const likeCount = engagement?.likeCount ?? 0;
  const liked = engagement?.liked ?? false;
  const commentCount = engagement?.commentCount ?? 0;
  const comments = engagement?.comments ?? [];

  // Load engagement counts when reel becomes active
  useEffect(() => {
    if (!isActive || engagement) return;
    let cancelled = false;
    fetch(`/api/videos/${video.id}/engage`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: VideoEngagement | null) => {
        if (!cancelled && data) {
          onEngagementChange(video.id, data);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isActive, video.id, engagement, onEngagementChange]);

  // Attach HLS chunked stream when active and release when inactive
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !isActive) return;

    let cancelled = false;

    async function playReel() {
      if (!el || cancelled) return;
      el.muted = isMuted;
      try {
        await el.play();
        if (!cancelled) {
          setIsPaused(false);
          setBlockedUnmuted(false);
        }
      } catch {
        try {
          el.muted = true;
          await el.play();
          if (!cancelled) {
            setIsPaused(false);
            setBlockedUnmuted(true);
          }
        } catch {
          if (!cancelled) {
            setIsPaused(true);
            setIsBuffering(false);
          }
        }
      }
    }

    const detach = attachVideoStream(el, video.videoUrl, {
      onManifestReady: () => {
        void playReel();
      },
    });
    void playReel();

    return () => {
      cancelled = true;
      el.pause();
      detach();
    };
  }, [isActive, video.videoUrl, isMuted]);

  const handleTogglePlay = async () => {
    if (commentsOpen) {
      setCommentsOpen(false);
      return;
    }
    const el = videoRef.current;
    if (!el) return;

    if (blockedUnmuted && isMuted) {
      onToggleMute(true);
      el.muted = false;
      setBlockedUnmuted(false);
      if (el.paused) {
        await el.play().catch(() => undefined);
      }
      return;
    }

    if (el.paused) {
      await el.play().catch(() => undefined);
      setIsPaused(false);
    } else {
      el.pause();
      setIsPaused(true);
      setIsBuffering(false);
    }
  };

  const handleToggleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (liking) return;

    const current: VideoEngagement = engagement ?? {
      likeCount: 0,
      liked: false,
      commentCount: 0,
      comments: [],
    };
    const nextLiked = !current.liked;
    onEngagementChange(video.id, {
      ...current,
      liked: nextLiked,
      likeCount: Math.max(0, current.likeCount + (nextLiked ? 1 : -1)),
    });

    setLiking(true);
    try {
      const res = await fetch(`/api/videos/${video.id}/like`, {
        method: "POST",
      });
      if (res.ok) {
        const data = (await res.json()) as {
          likeCount: number;
          liked: boolean;
        };
        onEngagementChange(video.id, {
          ...current,
          likeCount: data.likeCount,
          liked: data.liked,
        });
      }
    } finally {
      setLiking(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentBody.trim();
    if (!trimmed || postingComment) return;

    setPostingComment(true);
    try {
      const res = await fetch(`/api/videos/${video.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: trimmed,
          guestName: isLoggedIn ? undefined : guestName.trim() || undefined,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          comment: VideoComment;
          commentCount: number;
        };
        const current: VideoEngagement = engagement ?? {
          likeCount: 0,
          liked: false,
          commentCount: 0,
          comments: [],
        };
        onEngagementChange(video.id, {
          ...current,
          commentCount: data.commentCount,
          comments: [data.comment, ...current.comments],
        });
        setCommentBody("");
      }
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    const res = await fetch(
      `/api/videos/${video.id}/comments?commentId=${encodeURIComponent(
        commentId
      )}`,
      { method: "DELETE" }
    );
    if (res.ok && engagement) {
      const data = (await res.json()) as { commentCount: number };
      onEngagementChange(video.id, {
        ...engagement,
        commentCount: data.commentCount,
        comments: engagement.comments.filter((c) => c.id !== commentId),
      });
    }
  };

  return (
    <div
      onClick={() => void handleTogglePlay()}
      className="relative h-full w-full cursor-pointer overflow-hidden bg-black sm:max-w-[410px] sm:rounded-2xl sm:ring-1 sm:ring-emerald-500/25 shadow-2xl select-none"
    >
      <video
        ref={videoRef}
        poster={video.thumbnailUrl ?? undefined}
        loop
        playsInline
        muted={isMuted}
        preload="none"
        onLoadStart={() => {
          if (isActive) setIsBuffering(true);
        }}
        onWaiting={() => {
          if (isActive) setIsBuffering(true);
        }}
        onStalled={() => {
          if (isActive) setIsBuffering(true);
        }}
        onCanPlay={() => setIsBuffering(false)}
        onPlaying={() => setIsBuffering(false)}
        onTimeUpdate={(e) => {
          const vid = e.currentTarget;
          if (vid.readyState >= 3 && !vid.paused) {
            setIsBuffering(false);
          }
          if (vid.duration > 0) {
            setProgress((vid.currentTime / vid.duration) * 100);
          }
        }}
        onError={() => setIsBuffering(false)}
        className="h-full w-full object-cover"
      />

      {/* Top gradient + Mute control */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/70 to-transparent" />
      <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
        {(isMuted || blockedUnmuted) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setBlockedUnmuted(false);
              onToggleMute(true);
            }}
            className="rounded-full bg-black/70 px-3 py-1.5 text-xs font-medium text-white ring-1 ring-white/20 backdrop-blur-md transition hover:bg-black"
          >
            Tap to unmute
          </button>
        )}
        <button
          type="button"
          aria-label={isMuted ? "Unmute reel" : "Mute reel"}
          onClick={(e) => {
            e.stopPropagation();
            setBlockedUnmuted(false);
            onToggleMute();
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white ring-1 ring-white/20 backdrop-blur-md transition hover:bg-black/80"
        >
          {isMuted || blockedUnmuted ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M17.25 9.75 19.5 12m0 0 2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6 4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z"
              />
            </svg>
          ) : (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19.114 5.636a9 9 0 0 1 0 12.728M16.463 8.288a5.25 5.25 0 0 1 0 7.424M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z"
              />
            </svg>
          )}
        </button>
      </div>

      {/* YouTube Shorts style right-side action stack: Like, Comment, Share */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute right-3 bottom-20 z-20 flex flex-col items-center gap-4"
      >
        {/* Like */}
        <button
          type="button"
          aria-label={liked ? "Unlike short" : "Like short"}
          onClick={(e) => void handleToggleLike(e)}
          className="flex flex-col items-center gap-1 text-white"
        >
          <span
            className={`flex h-10 w-10 items-center justify-center rounded-full ring-1 backdrop-blur-md transition ${
              liked
                ? "bg-emerald-500 text-zinc-950 ring-emerald-300/60"
                : "bg-black/60 text-white ring-white/20 hover:bg-black/80"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill={liked ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth={liked ? 0 : 2}
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6.633 10.25c.806 0 1.533-.446 2.031-1.08a9.041 9.041 0 0 1 2.861-2.4c.723-.384 1.35-.956 1.653-1.715a4.498 4.498 0 0 0 .322-1.672V2.75a.75.75 0 0 1 .75-.75 2.25 2.25 0 0 1 2.25 2.25c0 1.152-.26 2.243-.723 3.218-.266.558.107 1.282.725 1.282m0 0h3.126c1.026 0 1.945.694 2.054 1.715.045.422.068.85.068 1.285a11.95 11.95 0 0 1-2.649 7.521c-.388.482-.987.729-1.605.729H13.48c-.483 0-.964-.078-1.423-.23l-3.114-1.04a4.501 4.501 0 0 0-1.423-.23H5.904m10.598-9.75H14.25M5.904 18.5c.083.205.173.405.27.602.197.4-.078.898-.523.898h-.908c-.889 0-1.713-.518-1.972-1.368a12 12 0 0 1-.521-3.507c0-1.553.295-3.036.831-4.398C3.387 9.953 4.167 9.5 5 9.5h1.053c.472 0 .745.556.5.96a8.958 8.958 0 0 0-1.302 4.665c0 1.194.232 2.333.654 3.375Z"
              />
            </svg>
          </span>
          <span className="text-[11px] font-medium drop-shadow">{likeCount}</span>
        </button>

        {/* Comments */}
        <button
          type="button"
          aria-label="Open comments"
          onClick={(e) => {
            e.stopPropagation();
            setCommentsOpen(true);
          }}
          className="flex flex-col items-center gap-1 text-white"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60 ring-1 ring-white/20 backdrop-blur-md transition hover:bg-black/80">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 0 1 .865-.501 48.172 48.172 0 0 0 3.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z"
              />
            </svg>
          </span>
          <span className="text-[11px] font-medium drop-shadow">
            {commentCount}
          </span>
        </button>

        {/* Share */}
        <ShareButton
          path={`/reels/${video.id}`}
          title={video.title}
          description={video.description}
          variant="reel"
        />
      </div>

      {/* Transparent loading spinner */}
      {isActive && isBuffering && !isPaused && (
        <div
          aria-label="Loading reel"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/30 ring-1 ring-white/25 backdrop-blur-md">
            <span className="h-7 w-7 animate-spin rounded-full border-2 border-white/25 border-t-white" />
          </span>
        </div>
      )}

      {/* Paused overlay indicator */}
      {isActive && isPaused && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/35 text-white ring-1 ring-white/30 backdrop-blur-md">
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              className="ml-1 h-7 w-7"
              aria-hidden="true"
            >
              <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14Z" />
            </svg>
          </span>
        </div>
      )}

      {/* Bottom caption overlay */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent pr-16 pl-4 pt-16 pb-5">
        <div className="mb-1.5 flex items-center gap-2">
          {video.authorAvatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={video.authorAvatar}
              alt={video.authorName || "Creator"}
              className="h-6 w-6 rounded-full object-cover ring-1 ring-emerald-400/50"
            />
          ) : (
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-zinc-950">
              {video.authorName
                ? video.authorName
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part[0]?.toUpperCase() || "")
                    .join("") || "GF"
                : "GF"}
            </span>
          )}
          <span className="text-xs font-semibold text-emerald-300">
            {video.authorName || "GouthamFlix Reels"}
          </span>
          <span className="text-[11px] text-zinc-400">
            · {formatRelativeDate(video.createdAt)}
          </span>
        </div>
        <h2 className="line-clamp-2 text-base font-semibold text-white">
          {video.title}
        </h2>
        {video.description && (
          <p className="mt-1 line-clamp-2 text-xs text-zinc-300">
            {video.description}
          </p>
        )}
      </div>

      {/* Slim progress indicator at very bottom */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/20">
        <div
          className="h-full bg-emerald-500 transition-[width] duration-100"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Shorts Comments Drawer */}
      {commentsOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-x-0 bottom-0 z-30 flex h-[68%] flex-col rounded-t-2xl border-t border-emerald-500/25 bg-zinc-950/95 backdrop-blur-md"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <h3 className="text-sm font-bold text-white">
              Comments ({commentCount})
            </h3>
            <button
              type="button"
              aria-label="Close comments"
              onClick={() => setCommentsOpen(false)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18 18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {comments.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">
                No comments yet. Start the conversation!
              </p>
            ) : (
              comments.map((comment) => (
                <div key={comment.id} className="flex items-start gap-2.5">
                  {comment.authorAvatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={comment.authorAvatar}
                      alt={comment.authorName}
                      className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-emerald-500/35"
                    />
                  ) : (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-[10px] font-bold text-emerald-400">
                      {comment.authorName[0]?.toUpperCase() || "V"}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-100">
                        {comment.authorName}
                      </span>
                      <span className="text-[10px] text-zinc-500">
                        {formatRelativeDate(comment.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-zinc-300">
                      {comment.body}
                    </p>
                  </div>
                  {comment.canDelete && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteComment(comment.id)}
                      className="text-[10px] text-zinc-500 hover:text-red-300"
                    >
                      Delete
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handlePostComment}
            className="border-t border-white/10 bg-black/60 p-3 space-y-2"
          >
            {!isLoggedIn && (
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Your name (optional)"
                  className="w-40 rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1 text-[11px] text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
                <Link
                  href="/profile"
                  className="text-[11px] font-medium text-emerald-400"
                >
                  Sign in →
                </Link>
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Add a comment..."
                maxLength={1000}
                className="min-w-0 flex-1 rounded-full border border-white/15 bg-zinc-900 px-3.5 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!commentBody.trim() || postingComment}
                className="shrink-0 rounded-full bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-40"
              >
                {postingComment ? "..." : "Post"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function ReelsPlayer({
  videos,
  initialNextOffset = 0,
  totalReels = videos.length,
  isLoggedIn = false,
}: {
  videos: VideoItem[];
  initialNextOffset?: number;
  totalReels?: number;
  isLoggedIn?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const nextOffsetRef = useRef<number>(initialNextOffset);
  const fetchingMoreRef = useRef(false);

  const [slides, setSlides] = useState<VideoItem[]>(videos);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [engagementMap, setEngagementMap] = useState<
    Record<string, VideoEngagement>
  >({});

  const updateEngagement = useCallback(
    (videoId: string, next: VideoEngagement) => {
      setEngagementMap((prev) => ({ ...prev, [videoId]: next }));
    },
    []
  );

  // Seamless 3-by-3 infinite loading + invisible loop-around when reaching end
  const loadNextBatch = useCallback(async () => {
    if (fetchingMoreRef.current || totalReels === 0) return;
    fetchingMoreRef.current = true;
    try {
      const res = await fetch(
        `/api/reels?offset=${nextOffsetRef.current}&limit=3`
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        videos?: VideoItem[];
        nextOffset?: number;
      };
      const batch = data.videos ?? [];
      if (batch.length > 0) {
        nextOffsetRef.current = data.nextOffset ?? 0;
        setSlides((prev) => [...prev, ...batch]);
      }
    } finally {
      fetchingMoreRef.current = false;
    }
  }, [totalReels]);

  useEffect(() => {
    if (totalReels > 0 && activeIndex >= slides.length - 2) {
      void loadNextBatch();
    }
  }, [activeIndex, slides.length, totalReels, loadNextBatch]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root || slides.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idx = Number(
              (entry.target as HTMLElement).dataset.reelIndex ?? 0
            );
            setActiveIndex(idx);
          }
        }
      },
      { root, threshold: [0.6] }
    );

    slideRefs.current.forEach((node) => {
      if (node) observer.observe(node);
    });

    return () => observer.disconnect();
  }, [slides.length]);

  if (slides.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-6 py-20 text-center">
        <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.7}
            className="h-8 w-8"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M7.5 3.75h9a2.25 2.25 0 0 1 2.25 2.25v12a2.25 2.25 0 0 1-2.25 2.25h-9A2.25 2.25 0 0 1 5.25 18V6A2.25 2.25 0 0 1 7.5 3.75Z"
            />
            <path
              d="M10.25 9.25v5.5l4.5-2.75-4.5-2.75Z"
              fill="currentColor"
              stroke="none"
            />
          </svg>
        </div>
        <h2 className="text-xl font-semibold text-white">No reels yet</h2>
        <p className="mt-2 max-w-md text-sm text-zinc-400">
          Short vertical videos uploaded from Profile or Admin will stream here.
        </p>
        <Link
          href="/profile"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
        >
          Post a Short
        </Link>
      </div>
    );
  }

  const scrollToSlide = (idx: number) => {
    const target = slideRefs.current[idx];
    if (target) {
      target.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="relative flex flex-1 justify-center">
      <div
        ref={containerRef}
        className="no-scrollbar h-[calc(100dvh-7.5rem)] w-full snap-y snap-mandatory overflow-y-scroll"
      >
        {slides.map((video, idx) => (
          <div
            key={`${video.id}-${idx}`}
            data-reel-index={idx}
            ref={(el) => {
              slideRefs.current[idx] = el;
            }}
            className="flex h-full w-full snap-start snap-always items-center justify-center sm:py-4"
          >
            <ReelCard
              video={video}
              isActive={idx === activeIndex}
              isMuted={isMuted}
              onToggleMute={(forceUnmute) => {
                setIsMuted((prev) => (forceUnmute ? false : !prev));
              }}
              engagement={engagementMap[video.id]}
              onEngagementChange={updateEngagement}
              isLoggedIn={isLoggedIn}
            />
          </div>
        ))}
      </div>

      {/* Desktop quick previous/next reel controls */}
      {(slides.length > 1 || totalReels > 0) && (
        <div className="hidden sm:flex fixed right-6 top-1/2 -translate-y-1/2 z-30 flex-col gap-3">
          <button
            type="button"
            aria-label="Previous reel"
            disabled={activeIndex === 0}
            onClick={() => scrollToSlide(Math.max(0, activeIndex - 1))}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-zinc-900/90 text-white shadow-lg transition hover:bg-zinc-800 disabled:opacity-30"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m4.5 15.75 7.5-7.5 7.5 7.5"
              />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Next reel"
            onClick={() => scrollToSlide(activeIndex + 1)}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-zinc-900/90 text-white shadow-lg transition hover:bg-zinc-800"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m19.5 8.25-7.5 7.5-7.5-7.5"
              />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
