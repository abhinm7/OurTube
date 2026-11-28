import { Suspense } from "react";
import { connection } from "next/server";
import { AdminDashboard } from "@/components/AdminDashboard";
import { isAdminAuthenticated } from "@/lib/auth";
import { getStorageStatus, listVideos } from "@/lib/storage";

async function AdminLoader() {
  await connection();
  const authenticated = await isAdminAuthenticated();
  const storageStatus = getStorageStatus();
  const videos = authenticated ? await listVideos() : [];

  return (
    <AdminDashboard
      initialAuthenticated={authenticated}
      initialVideos={videos}
      storageStatus={storageStatus}
    />
  );
}

function AdminSkeleton() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#050706]">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-800 border-t-emerald-500" />
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminLoader />
    </Suspense>
  );
}
