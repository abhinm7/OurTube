import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getCurrentActor, isAdminAuthenticated } from "@/lib/auth";
import { dbGetVideoEngagement, isDatabaseConfigured } from "@/lib/db";

export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/api/videos/[id]/engage">
) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      likeCount: 0,
      liked: false,
      commentCount: 0,
      comments: [],
    });
  }

  const { id } = await ctx.params;
  const [actor, isAdmin] = await Promise.all([
    getCurrentActor(),
    isAdminAuthenticated(),
  ]);

  try {
    const engagement = await dbGetVideoEngagement(id, {
      actorId: actor.actorId,
      viewerUserId: actor.userId,
      isAdmin,
    });
    return NextResponse.json(engagement);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load engagement.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
