import { Suspense } from "react";
import { connection } from "next/server";
import { FeedGrid } from "@/components/FeedGrid";
import { listVideos } from "@/lib/storage";

async function FeedLoader() {
  await connection();
  const videos = await listVideos("feed");
  return <FeedGrid videos={videos} />;
}

function FeedSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-5 h-7 w-24 animate-pulse rounded-md bg-zinc-800" />
      <div className="grid grid-cols-1 gap-x-4 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div key={idx} className="flex flex-col gap-3">
            <div className="aspect-video w-full animate-pulse rounded-xl bg-zinc-900" />
            <div className="flex gap-3">
              <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-zinc-800" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-4/5 animate-pulse rounded bg-zinc-800" />
                <div className="h-3 w-2/5 animate-pulse rounded bg-zinc-900" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<FeedSkeleton />}>
      <FeedLoader />
    </Suspense>
  );
}
