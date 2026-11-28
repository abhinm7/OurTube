import Link from "next/link";
import { ShareButton } from "@/components/ShareButton";
import { formatDuration, formatRelativeDate } from "@/lib/format";
import type { VideoItem } from "@/lib/types";

export function FeedGrid({ videos }: { videos: VideoItem[] }) {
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
              d="m15.75 10.5 4.72-4.72a.75.75 0 0 1 1.28.53v11.38a.75.75 0 0 1-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25h-9A2.25 2.25 0 0 0 2.25 7.5v9a2.25 2.25 0 0 0 2.25 2.25Z"
            />
          </svg>
        </div>
        <h2 className="text-xl font-semibold text-white">No feed videos yet</h2>
        <p className="mt-2 max-w-md text-sm text-zinc-400">
          Videos uploaded to the Feed from the admin studio will appear here in
          order.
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

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-5 flex items-center justify-between">
        <h1 className="text-lg font-semibold tracking-tight text-white sm:text-xl">
          Feed
        </h1>
        <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
          {videos.length} {videos.length === 1 ? "video" : "videos"}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-x-4 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {videos.map((video) => (
          <Link
            key={video.id}
            href={`/watch/${video.id}`}
            className="group flex flex-col focus:outline-none"
          >
            <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-zinc-950 ring-1 ring-emerald-500/15 transition group-hover:ring-emerald-400/50">
              {video.thumbnailUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={video.thumbnailUrl}
                  alt={video.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                />
              ) : (
                <video
                  src={`${video.videoUrl}#t=0.5`}
                  preload="metadata"
                  muted
                  playsInline
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                />
              )}

              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition duration-200 group-hover:bg-black/30 group-hover:opacity-100">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/35 text-white shadow-lg ring-1 ring-white/30 backdrop-blur-md">
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="ml-0.5 h-5 w-5"
                    aria-hidden="true"
                  >
                    <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14Z" />
                  </svg>
                </span>
              </div>

              {video.duration > 0 && (
                <span className="absolute right-2 bottom-2 rounded-md border border-emerald-500/20 bg-black/85 px-1.5 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
                  {formatDuration(video.duration)}
                </span>
              )}
            </div>

            <div className="mt-3 flex items-start gap-3 px-0.5">
              {video.authorAvatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={video.authorAvatar}
                  alt={video.authorName || "Creator"}
                  className="mt-0.5 h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-emerald-500/35"
                />
              ) : (
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xs font-bold text-emerald-400 ring-1 ring-emerald-500/30">
                  {video.authorName
                    ? video.authorName
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((part) => part[0]?.toUpperCase() || "")
                        .join("") || "GF"
                    : "GF"}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h2 className="line-clamp-2 text-sm font-semibold leading-snug text-zinc-100 group-hover:text-emerald-300 transition-colors">
                  {video.title}
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  {video.authorName || "GouthamFlix"} ·{" "}
                  {formatRelativeDate(video.createdAt)}
                </p>
              </div>
              <ShareButton
                path={`/watch/${video.id}`}
                title={video.title}
                description={video.description}
                variant="icon"
              />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
