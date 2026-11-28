import { Suspense } from "react";
import { connection } from "next/server";
import { ProfileView } from "@/components/ProfileView";
import { getAuthenticatedUserId } from "@/lib/auth";
import {
  dbFindUserById,
  isDatabaseConfigured,
  toPublicUser,
} from "@/lib/db";
import { getStorageStatus, listVideosByUser } from "@/lib/storage";

async function ProfileLoader() {
  await connection();
  const storageStatus = getStorageStatus();
  const userId = await getAuthenticatedUserId();

  if (!userId || !isDatabaseConfigured()) {
    return (
      <ProfileView
        initialUser={null}
        initialVideos={[]}
        storageStatus={storageStatus}
      />
    );
  }

  const userRecord = await dbFindUserById(userId);
  if (!userRecord) {
    return (
      <ProfileView
        initialUser={null}
        initialVideos={[]}
        storageStatus={storageStatus}
      />
    );
  }

  const videos = await listVideosByUser(userRecord.id);
  return (
    <ProfileView
      initialUser={toPublicUser(userRecord)}
      initialVideos={videos}
      storageStatus={storageStatus}
    />
  );
}

function ProfileSkeleton() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <div className="h-32 animate-pulse rounded-2xl bg-zinc-900" />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileLoader />
    </Suspense>
  );
}
