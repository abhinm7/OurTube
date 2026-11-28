import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getCurrentActor, VISITOR_COOKIE_NAME } from "@/lib/auth";
import { dbToggleVideoLike, isDatabaseConfigured } from "@/lib/db";

export async function POST(
  _request: NextRequest,
  ctx: RouteContext<"/api/videos/[id]/like">
) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 500 }
    );
  }

  const { id } = await ctx.params;
  if (!id) {
    return NextResponse.json({ error: "Missing video ID" }, { status: 400 });
  }

  try {
    const actor = await getCurrentActor();
    let actorId = actor.actorId;
    let newVisitorId: string | null = null;

    if (!actorId) {
      newVisitorId = crypto.randomUUID().replace(/-/g, "");
      actorId = `anon:${newVisitorId}`;
    }

    const result = await dbToggleVideoLike(id, actorId);
    const response = NextResponse.json(result);

    if (newVisitorId) {
      response.cookies.set(VISITOR_COOKIE_NAME, newVisitorId, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
    }

    return response;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update like.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
