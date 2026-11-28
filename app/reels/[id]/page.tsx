import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ReelsPlayer } from "@/components/ReelsPlayer";
import { getAuthenticatedUserId } from "@/lib/auth";
import { buildVideoMetadata } from "@/lib/metadata";
import { getVideoById, listReelsPage } from "@/lib/storage";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return buildVideoMetadata(id, "/reels");
}

async function SharedReelLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const [target, page, userId] = await Promise.all([
    getVideoById(id),
    listReelsPage({ offset: 0, limit: 3 }),
    getAuthenticatedUserId(),
  ]);

  // Put shared reel first in the 3-reel initial batch while keeping seamless 3-by-3 pagination
  const initialVideos =
    target && target.kind === "reel"
      ? [target, ...page.videos.filter((v) => v.id !== target.id)].slice(0, 3)
      : page.videos;

  return (
    <ReelsPlayer
      videos={initialVideos}
      initialNextOffset={page.nextOffset}
      totalReels={page.total}
      isLoggedIn={Boolean(userId)}
    />
  );
}

function ReelsSkeleton() {
  return (
    <div className="flex h-[calc(100dvh-7.5rem)] items-center justify-center p-4">
      <div className="h-full w-full max-w-[410px] animate-pulse rounded-2xl bg-zinc-900" />
    </div>
  );
}

export default function SharedReelPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<ReelsSkeleton />}>
      <SharedReelLoader params={params} />
    </Suspense>
  );
}
