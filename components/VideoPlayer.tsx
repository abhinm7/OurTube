"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatDuration } from "@/lib/format";
import { attachVideoStream } from "@/lib/hlsClient";

const INACTIVITY_MS = 3000;

interface VideoPlayerProps {
  src: string;
  poster?: string | null;
  title: string;
  initialDuration?: number;
}

export function VideoPlayer({
  src,
  poster,
  title,
  initialDuration = 0,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seekFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(
    Number.isFinite(initialDuration) && initialDuration > 0
      ? initialDuration
      : 0
  );
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubTime, setScrubTime] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [mutedAutoplayNotice, setMutedAutoplayNotice] = useState(false);
  const [seekFeedback, setSeekFeedback] = useState<"-10s" | "+10s" | null>(
    null
  );

  const syncDuration = useCallback(
    (vid: HTMLVideoElement | null) => {
      if (!vid) return;
      if (Number.isFinite(vid.duration) && vid.duration > 0) {
        setDuration(vid.duration);
      } else if (Number.isFinite(initialDuration) && initialDuration > 0) {
        setDuration(initialDuration);
      }
    },
    [initialDuration]
  );

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(
    (playing: boolean) => {
      clearHideTimer();
      if (!playing) {
        setControlsVisible(true);
        return;
      }
      hideTimerRef.current = setTimeout(() => {
        setControlsVisible(false);
      }, INACTIVITY_MS);
    },
    [clearHideTimer]
  );

  const revealControls = useCallback(
    (playingOverride?: boolean) => {
      setControlsVisible(true);
      const playing =
        playingOverride !== undefined
          ? playingOverride
          : !(videoRef.current?.paused ?? true);
      scheduleHide(playing);
    },
    [scheduleHide]
  );

  // Attach chunked HLS stream (~10s buffer) and auto-play on mount
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;

    async function startPlayback() {
      if (!video || cancelled) return;
      syncDuration(video);
      try {
        await video.play();
        if (!cancelled) {
          setIsPlaying(true);
          scheduleHide(true);
        }
      } catch {
        // Browser blocked unmuted autoplay on direct load; try muted autoplay
        try {
          video.muted = true;
          setIsMuted(true);
          await video.play();
          if (!cancelled) {
            setIsPlaying(true);
            setMutedAutoplayNotice(true);
            scheduleHide(true);
          }
        } catch {
          if (!cancelled) {
            setIsPlaying(false);
            setIsBuffering(false);
            setControlsVisible(true);
          }
        }
      }
    }

    const detachStream = attachVideoStream(video, src, {
      onDuration: (total) => {
        if (!cancelled && Number.isFinite(total) && total > 0) {
          setDuration(total);
        }
      },
      onManifestReady: () => {
        void startPlayback();
      },
    });

    // Also attempt start immediately for native/Safari or cached sources
    void startPlayback();

    return () => {
      cancelled = true;
      detachStream();
      clearHideTimer();
      if (seekFeedbackTimerRef.current) {
        clearTimeout(seekFeedbackTimerRef.current);
      }
    };
  }, [src, clearHideTimer, scheduleHide, syncDuration]);

  // Keep fullscreen state synced with Esc key / browser controls
  useEffect(() => {
    function handleFullscreenChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
      revealControls();
    }
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, [revealControls]);

  const togglePlay = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      try {
        await video.play();
        setIsPlaying(true);
        revealControls(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      video.pause();
      setIsPlaying(false);
      setIsBuffering(false);
      revealControls(false);
    }
  }, [revealControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video) return;
      const effectiveDuration =
        Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : duration;
      const baseTime = video.currentTime;
      const rawNext = baseTime + delta;
      const next =
        effectiveDuration > 0
          ? Math.min(effectiveDuration, Math.max(0, rawNext))
          : Math.max(0, rawNext);

      setIsBuffering(true);
      video.currentTime = next;
      setCurrentTime(next);

      setSeekFeedback(delta < 0 ? "-10s" : "+10s");
      if (seekFeedbackTimerRef.current) {
        clearTimeout(seekFeedbackTimerRef.current);
      }
      seekFeedbackTimerRef.current = setTimeout(() => {
        setSeekFeedback(null);
      }, 650);

      revealControls();
    },
    [duration, revealControls]
  );

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted) {
      setMutedAutoplayNotice(false);
    }
    revealControls();
  }, [revealControls]);

  const toggleFullscreen = useCallback(async () => {
    const container = containerRef.current;
    if (!container) return;
    try {
      if (!document.fullscreenElement) {
        await container.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore unsupported fullscreen environments
    }
    revealControls();
  }, [revealControls]);

  // Keyboard shortcuts while player is focused or active
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA")
      ) {
        return;
      }

      if (e.code === "Space" || e.key.toLowerCase() === "k") {
        e.preventDefault();
        void togglePlay();
      } else if (e.key === "ArrowLeft" || e.key.toLowerCase() === "j") {
        e.preventDefault();
        seekBy(-10);
      } else if (e.key === "ArrowRight" || e.key.toLowerCase() === "l") {
        e.preventDefault();
        seekBy(10);
      } else if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        toggleMute();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [togglePlay, seekBy, toggleFullscreen, toggleMute]);

  const handleContainerClick = () => {
    if (!controlsVisible) {
      revealControls();
    } else {
      void togglePlay();
    }
  };

  const displayTime = isScrubbing ? scrubTime : currentTime;
  const progressPercent =
    duration > 0 ? Math.min(100, Math.max(0, (displayTime / duration) * 100)) : 0;

  return (
    <div
      ref={containerRef}
      onPointerMove={() => revealControls()}
      onPointerDown={() => revealControls()}
      onClick={handleContainerClick}
      className={`relative aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-2xl ring-1 ring-emerald-500/20 select-none ${
        !controlsVisible && isPlaying ? "cursor-none" : "cursor-pointer"
      }`}
    >
      <video
        ref={videoRef}
        poster={poster ?? undefined}
        playsInline
        preload="auto"
        onLoadStart={() => setIsBuffering(true)}
        onLoadedMetadata={(e) => syncDuration(e.currentTarget)}
        onDurationChange={(e) => syncDuration(e.currentTarget)}
        onCanPlay={(e) => {
          syncDuration(e.currentTarget);
          setIsBuffering(false);
        }}
        onWaiting={() => setIsBuffering(true)}
        onStalled={() => setIsBuffering(true)}
        onSeeking={() => setIsBuffering(true)}
        onSeeked={() => setIsBuffering(false)}
        onPlaying={() => {
          setIsBuffering(false);
          setIsPlaying(true);
        }}
        onTimeUpdate={(e) => {
          const vid = e.currentTarget;
          if (!isScrubbing) {
            setCurrentTime(vid.currentTime);
          }
          if (!vid.paused && vid.readyState >= 3) {
            setIsBuffering(false);
          }
          syncDuration(vid);
        }}
        onPlay={() => {
          setIsPlaying(true);
          scheduleHide(true);
        }}
        onPause={() => {
          setIsPlaying(false);
          setIsBuffering(false);
          revealControls(false);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setIsBuffering(false);
          revealControls(false);
        }}
        onError={() => setIsBuffering(false)}
        className="h-full w-full object-contain"
      />

      {/* Transparent loading spinner shown whenever video is loading/buffering */}
      {isBuffering && (
        <div
          aria-label="Loading video"
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/30 ring-1 ring-white/25 backdrop-blur-md">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/25 border-t-white" />
          </div>
        </div>
      )}

      {/* Subtle tap-to-unmute pill if browser blocked unmuted autoplay */}
      {mutedAutoplayNotice && isMuted && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleMute();
          }}
          className="absolute top-4 left-4 z-30 inline-flex items-center gap-1.5 rounded-full bg-black/80 px-3.5 py-1.5 text-xs font-medium text-white ring-1 ring-emerald-500/35 backdrop-blur-md transition hover:bg-black"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            className="h-3.5 w-3.5 text-emerald-400"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M17.25 9.75 19.5 12m0 0 2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6 4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z"
            />
          </svg>
          Tap to unmute
        </button>
      )}

      {/* Brief seek indicator */}
      {seekFeedback && (
        <div className="pointer-events-none absolute inset-x-0 top-1/4 z-20 flex justify-center">
          <span className="rounded-full bg-black/80 px-4 py-1.5 text-sm font-semibold text-emerald-300 ring-1 ring-emerald-500/40 backdrop-blur-md">
            {seekFeedback}
          </span>
        </div>
      )}

      {/* Overlay controls: fade away completely after 3s of inactivity */}
      <div
        className={`absolute inset-0 z-20 flex flex-col justify-between transition-opacity duration-300 ${
          controlsVisible
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      >
        {/* Top gradient & title inside fullscreen */}
        <div className="bg-gradient-to-b from-black/75 via-black/30 to-transparent px-4 pt-3 pb-8">
          {isFullscreen && (
            <p className="truncate text-sm font-semibold text-white drop-shadow">
              {title}
            </p>
          )}
        </div>

        {/* Center custom controls: -10s | Play/Pause | +10s */}
        <div className="flex items-center justify-center gap-6 sm:gap-10">
          {/* 10 Seconds Back */}
          <button
            type="button"
            aria-label="Rewind 10 seconds"
            onClick={(e) => {
              e.stopPropagation();
              seekBy(-10);
            }}
            className="group flex h-13 w-13 flex-col items-center justify-center rounded-full bg-black/45 text-white ring-1 ring-white/25 backdrop-blur-md transition hover:scale-105 hover:bg-black/65 hover:ring-white/45 active:scale-95 sm:h-15 sm:w-15"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="h-5 w-5 sm:h-6 sm:w-6"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3"
              />
            </svg>
            <span className="-mt-0.5 text-[10px] font-bold tracking-tight text-zinc-200">
              10s
            </span>
          </button>

          {/* Transparent Center Play / Pause Button */}
          <button
            type="button"
            aria-label={isPlaying ? "Pause video" : "Play video"}
            onClick={(e) => {
              e.stopPropagation();
              void togglePlay();
            }}
            className={`flex h-16 w-16 items-center justify-center rounded-full bg-black/35 text-white shadow-lg ring-1 ring-white/30 backdrop-blur-md transition hover:scale-105 hover:bg-black/55 hover:ring-white/50 active:scale-95 sm:h-20 sm:w-20 ${
              isBuffering ? "opacity-0 pointer-events-none" : "opacity-100"
            }`}
          >
            {isPlaying ? (
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="h-8 w-8 sm:h-9 sm:w-9"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M6.75 5.25a.75.75 0 0 1 .75-.75H9a.75.75 0 0 1 .75.75v13.5a.75.75 0 0 1-.75.75H7.5a.75.75 0 0 1-.75-.75V5.25Zm7.5 0A.75.75 0 0 1 15 4.5h1.5a.75.75 0 0 1 .75.75v13.5a.75.75 0 0 1-.75.75H15a.75.75 0 0 1-.75-.75V5.25Z"
                  clipRule="evenodd"
                />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="ml-1 h-8 w-8 sm:h-9 sm:w-9"
                aria-hidden="true"
              >
                <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14Z" />
              </svg>
            )}
          </button>

          {/* 10 Seconds Forward */}
          <button
            type="button"
            aria-label="Forward 10 seconds"
            onClick={(e) => {
              e.stopPropagation();
              seekBy(10);
            }}
            className="group flex h-13 w-13 flex-col items-center justify-center rounded-full bg-black/45 text-white ring-1 ring-white/25 backdrop-blur-md transition hover:scale-105 hover:bg-black/65 hover:ring-white/45 active:scale-95 sm:h-15 sm:w-15"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="h-5 w-5 sm:h-6 sm:w-6"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m15 15 6-6m0 0-6-6m6 6H9a6 6 0 0 0 0 12h3"
              />
            </svg>
            <span className="-mt-0.5 text-[10px] font-bold tracking-tight text-zinc-200">
              10s
            </span>
          </button>
        </div>

        {/* Bottom bar: progress scrub + time + mute + bottom fullscreen */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-gradient-to-t from-black/90 via-black/55 to-transparent px-3 pt-8 pb-3 sm:px-4"
        >
          {/* Progress track */}
          <div className="group/bar relative mb-2.5 flex h-5 items-center">
            <div className="relative h-1.5 w-full rounded-full bg-white/25 transition-all group-hover/bar:h-2">
              <div
                className="h-full rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]"
                style={{ width: `${progressPercent}%` }}
              />
              <span
                className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400 shadow-md ring-2 ring-white/80 transition-transform group-hover/bar:scale-110"
                style={{ left: `${progressPercent}%` }}
              />
            </div>
            <input
              type="range"
              aria-label="Seek video"
              min={0}
              max={duration > 0 ? duration : 100}
              step={0.1}
              value={Math.min(displayTime, duration > 0 ? duration : 100)}
              onPointerDown={() => {
                setIsScrubbing(true);
                setScrubTime(currentTime);
                revealControls();
              }}
              onChange={(e) => {
                const val = Number(e.target.value);
                setScrubTime(val);
                const video = videoRef.current;
                if (video) {
                  setIsBuffering(true);
                  video.currentTime = val;
                }
                setCurrentTime(val);
                revealControls();
              }}
              onPointerUp={() => {
                setIsScrubbing(false);
                revealControls();
              }}
              onPointerCancel={() => {
                setIsScrubbing(false);
              }}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                aria-label={isPlaying ? "Pause" : "Play"}
                onClick={() => void togglePlay()}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white transition hover:bg-white/15"
              >
                {isPlaying ? (
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <path d="M6.75 5.25a.75.75 0 0 1 .75-.75H9a.75.75 0 0 1 .75.75v13.5a.75.75 0 0 1-.75.75H7.5a.75.75 0 0 1-.75-.75V5.25Zm7.5 0A.75.75 0 0 1 15 4.5h1.5a.75.75 0 0 1 .75.75v13.5a.75.75 0 0 1-.75.75H15a.75.75 0 0 1-.75-.75V5.25Z" />
                  </svg>
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14Z" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                aria-label={isMuted ? "Unmute" : "Mute"}
                onClick={toggleMute}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white transition hover:bg-white/15"
              >
                {isMuted ? (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    className="h-5 w-5 text-zinc-300"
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

              <span className="font-mono text-xs text-zinc-200">
                {formatDuration(displayTime)} / {formatDuration(duration)}
              </span>
            </div>

            {/* Bottom Fullscreen Button */}
            <button
              type="button"
              aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              onClick={() => void toggleFullscreen()}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-emerald-500/15 px-2.5 text-xs font-medium text-emerald-200 ring-1 ring-emerald-500/30 transition hover:bg-emerald-500/25"
            >
              {isFullscreen ? (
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
                    d="M9 9V4.5M9 9H4.5M9 9 3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5 5.25 5.25"
                  />
                </svg>
              ) : (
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
                    d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15"
                  />
                </svg>
              )}
              <span className="hidden sm:inline">
                {isFullscreen ? "Exit" : "Fullscreen"}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
