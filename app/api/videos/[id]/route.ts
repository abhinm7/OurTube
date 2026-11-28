import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getAuthenticatedUserId, isAdminAuthenticated } from "@/lib/auth";
import { deleteVideoById, getVideoById } from "@/lib/storage";

export async function DELETE(
  _request: NextRequest,
  ctx: RouteContext<"/api/videos/[id]">
) {
  const [isAdmin, userId] = await Promise.all([
    isAdminAuthenticated(),
    getAuthenticatedUserId(),
  ]);

  if (!isAdmin && !userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!id) {
    return NextResponse.json({ error: "Missing video ID" }, { status: 400 });
  }

  try {
    if (!isAdmin) {
      const existing = await getVideoById(id);
      if (!existing) {
        return NextResponse.json({ error: "Video not found" }, { status: 404 });
      }
      if (!userId || existing.userId !== userId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const deleted = await deleteVideoById(id);
    if (!deleted) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to delete video.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
