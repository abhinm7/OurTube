"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatRelativeDate } from "@/lib/format";
import { attachVideoStream } from "@/lib/hlsClient";
import type { VideoItem } from "@/lib/types";

function ReelCard({
  video,
  isActive,
  isMuted,
  onToggleMute,
}: {
  video: VideoItem;
  isActive: boolean;
  isMuted: boolean;
  onToggleMute: (forceUnmute?: boolean) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [blockedUnmuted, setBlockedUnmuted] = useState(false);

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
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-4 pt-16 pb-5">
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
    </div>
  );
}

export function ReelsPlayer({ videos }: { videos: VideoItem[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    const root = containerRef.current;
    if (!root || videos.length === 0) return;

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
  }, [videos.length]);

  if (videos.length === 0) {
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
          Short vertical videos uploaded as Reels from the admin studio will
          stream here.
        </p>
        <Link
          href="/admin"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
        >
          Go to Admin Upload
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
        {videos.map((video, idx) => (
          <div
            key={video.id}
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
            />
          </div>
        ))}
      </div>

      {/* Desktop quick previous/next reel controls */}
      {videos.length > 1 && (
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
            disabled={activeIndex >= videos.length - 1}
            onClick={() =>
              scrollToSlide(Math.min(videos.length - 1, activeIndex + 1))
            }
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
                d="m19.5 8.25-7.5 7.5-7.5-7.5"
              />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
