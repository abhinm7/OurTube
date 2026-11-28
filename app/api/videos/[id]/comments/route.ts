import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getAuthenticatedUserId, isAdminAuthenticated } from "@/lib/auth";
import {
  dbAddVideoComment,
  dbDeleteVideoComment,
  dbFindUserById,
  isDatabaseConfigured,
} from "@/lib/db";

export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/videos/[id]/comments">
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
    const bodyJson = (await request.json()) as {
      body?: string;
      guestName?: string;
    };
    const text = (bodyJson.body ?? "").trim();
    if (!text) {
      return NextResponse.json(
        { error: "Comment cannot be empty." },
        { status: 400 }
      );
    }
    if (text.length > 1000) {
      return NextResponse.json(
        { error: "Comment is too long (max 1000 characters)." },
        { status: 400 }
      );
    }

    const userId = await getAuthenticatedUserId();
    let authorName = (bodyJson.guestName ?? "").trim() || "Viewer";
    let authorAvatar: string | null = null;
    let verifiedUserId: string | null = null;

    if (userId) {
      const user = await dbFindUserById(userId);
      if (user) {
        verifiedUserId = user.id;
        authorName = `${user.firstName} ${user.lastName}`.trim();
        authorAvatar = user.avatarUrl;
      }
    }

    const added = await dbAddVideoComment({
      id: crypto.randomUUID().replace(/-/g, "").slice(0, 16),
      videoId: id,
      userId: verifiedUserId,
      authorName,
      authorAvatar,
      body: text,
    });

    return NextResponse.json(added, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to post comment.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/videos/[id]/comments">
) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 500 }
    );
  }

  const { id } = await ctx.params;
  const commentId = new URL(request.url).searchParams.get("commentId");
  if (!id || !commentId) {
    return NextResponse.json(
      { error: "Missing videoId or commentId." },
      { status: 400 }
    );
  }

  const [userId, isAdmin] = await Promise.all([
    getAuthenticatedUserId(),
    isAdminAuthenticated(),
  ]);

  if (!userId && !isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await dbDeleteVideoComment({
      commentId,
      videoId: id,
      userId,
      isAdmin,
    });
    if (!result.deleted) {
      return NextResponse.json(
        { error: "Comment not found or forbidden." },
        { status: 404 }
      );
    }
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to delete comment.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
