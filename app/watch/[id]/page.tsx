import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { VideoPlayer } from "@/components/VideoPlayer";
import { WatchEngagement } from "@/components/WatchEngagement";
import { getCurrentActor, isAdminAuthenticated } from "@/lib/auth";
import {
  dbFindUserById,
  dbGetVideoEngagement,
  isDatabaseConfigured,
  toPublicUser,
} from "@/lib/db";
import { formatDuration, formatRelativeDate } from "@/lib/format";
import { buildVideoMetadata } from "@/lib/metadata";
import { getVideoById, listVideos } from "@/lib/storage";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return buildVideoMetadata(id, "/watch");
}

async function WatchContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;

  const [video, allFeed, actor, isAdmin] = await Promise.all([
    getVideoById(id),
    listVideos("feed"),
    getCurrentActor(),
    isAdminAuthenticated(),
  ]);

  if (!video) {
    notFound();
  }

  const [engagement, viewerRecord] = await Promise.all([
    isDatabaseConfigured()
      ? dbGetVideoEngagement(video.id, {
          actorId: actor.actorId,
          viewerUserId: actor.userId,
          isAdmin,
        })
      : Promise.resolve({
          likeCount: 0,
          liked: false,
          commentCount: 0,
          comments: [],
        }),
    actor.userId && isDatabaseConfigured()
      ? dbFindUserById(actor.userId)
      : Promise.resolve(null),
  ]);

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

          <WatchEngagement
            videoId={video.id}
            title={video.title}
            description={video.description}
            creatorName={video.authorName || "GouthamFlix"}
            creatorAvatar={video.authorAvatar ?? null}
            createdAt={video.createdAt}
            duration={video.duration}
            initialEngagement={engagement}
            currentUser={viewerRecord ? toPublicUser(viewerRecord) : null}
          />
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
