import { Suspense } from "react";
import { connection } from "next/server";
import { ReelsPlayer } from "@/components/ReelsPlayer";
import { listVideos } from "@/lib/storage";

async function ReelsLoader() {
  await connection();
  const reels = await listVideos("reel");
  return <ReelsPlayer videos={reels} />;
}

function ReelsSkeleton() {
  return (
    <div className="flex h-[calc(100dvh-7.5rem)] items-center justify-center p-4">
      <div className="h-full w-full max-w-[410px] animate-pulse rounded-2xl bg-zinc-900" />
    </div>
  );
}

export default function ReelsPage() {
  return (
    <Suspense fallback={<ReelsSkeleton />}>
      <ReelsLoader />
    </Suspense>
  );
}
