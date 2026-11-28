import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { VideoPlayer } from "@/components/VideoPlayer";
import { formatDuration, formatRelativeDate } from "@/lib/format";
import { getVideoById, listVideos } from "@/lib/storage";

async function WatchContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const [video, allFeed] = await Promise.all([
    getVideoById(id),
    listVideos("feed"),
  ]);

  if (!video) {
    notFound();
  }

  const upNext = allFeed.filter((item) => item.id !== video.id);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <VideoPlayer
            src={video.videoUrl}
            poster={video.thumbnailUrl}
            title={video.title}
            initialDuration={video.duration}
          />

          <div className="mt-4">
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              {video.title}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
                {video.authorAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={video.authorAvatar}
                    alt={video.authorName || "Creator"}
                    className="h-6 w-6 rounded-full object-cover ring-1 ring-emerald-500/35"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-[10px] font-bold text-emerald-400 ring-1 ring-emerald-500/30">
                    {video.authorName
                      ? video.authorName
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((part) => part[0]?.toUpperCase() || "")
                          .join("") || "GF"
                      : "GF"}
                  </span>
                )}
                {video.authorName || "GouthamFlix"}
              </span>
              <span>·</span>
              <span>{formatRelativeDate(video.createdAt)}</span>
              {video.duration > 0 && (
                <>
                  <span>·</span>
                  <span>{formatDuration(video.duration)}</span>
                </>
              )}
            </div>

            {video.description && (
              <div className="mt-4 rounded-xl border border-emerald-500/15 bg-zinc-950/80 p-4 text-sm leading-relaxed whitespace-pre-wrap text-zinc-300">
                {video.description}
              </div>
            )}
          </div>
        </div>

        <aside className="space-y-3">
          <h2 className="text-sm font-semibold tracking-wide text-emerald-400 uppercase">
            Up Next
          </h2>
          {upNext.length === 0 ? (
            <p className="rounded-xl border border-emerald-500/15 bg-zinc-950/60 p-4 text-sm text-zinc-400">
              No other videos in the feed yet.
            </p>
          ) : (
            <div className="space-y-3">
              {upNext.map((item) => (
                <Link
                  key={item.id}
                  href={`/watch/${item.id}`}
                  className="group flex gap-3 rounded-xl p-1.5 transition hover:bg-emerald-500/10"
                >
                  <div className="relative aspect-video w-40 shrink-0 overflow-hidden rounded-lg bg-zinc-950 ring-1 ring-emerald-500/15 group-hover:ring-emerald-400/50">
                    {item.thumbnailUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        className="h-full w-full object-cover transition group-hover:scale-105"
                      />
                    ) : (
                      <video
                        src={`${item.videoUrl}#t=0.5`}
                        preload="metadata"
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    )}
                    {item.duration > 0 && (
                      <span className="absolute right-1.5 bottom-1.5 rounded bg-black/80 px-1 py-0.5 font-mono text-[10px] text-white">
                        {formatDuration(item.duration)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 py-0.5">
                    <p className="line-clamp-2 text-sm font-medium text-zinc-100 group-hover:text-white">
                      {item.title}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      {formatRelativeDate(item.createdAt)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function WatchSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="aspect-video w-full animate-pulse rounded-2xl bg-zinc-900" />
          <div className="mt-4 h-7 w-2/3 animate-pulse rounded bg-zinc-800" />
        </div>
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-xl bg-zinc-900" />
          <div className="h-24 animate-pulse rounded-xl bg-zinc-900" />
        </div>
      </div>
    </div>
  );
}

export default function WatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<WatchSkeleton />}>
      <WatchContent params={params} />
    </Suspense>
  );
}
