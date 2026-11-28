import { NextResponse } from "next/server";
import { getAuthenticatedUserId, isAdminAuthenticated } from "@/lib/auth";
import {
  createCloudinaryUploadSignature,
  getStorageBackend,
} from "@/lib/storage";
import type { VideoKind } from "@/lib/types";

export async function POST(request: Request) {
  const [isAdmin, userId] = await Promise.all([
    isAdminAuthenticated(),
    getAuthenticatedUserId(),
  ]);
  if (!isAdmin && !userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (getStorageBackend() !== "cloudinary") {
    return NextResponse.json(
      { error: "Cloudinary is not configured." },
      { status: 400 }
    );
  }

  try {
    const body = (await request.json()) as {
      title?: string;
      description?: string;
      kind?: string;
      duration?: number;
    };

    const kind: VideoKind = body.kind === "reel" ? "reel" : "feed";
    const signed = createCloudinaryUploadSignature({
      title: body.title ?? "",
      description: body.description ?? "",
      kind,
      duration: Number(body.duration ?? 0),
    });

    return NextResponse.json(signed);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to sign upload.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
