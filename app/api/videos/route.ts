import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  getStorageBackend,
  listVideos,
  saveCloudinaryVideo,
  saveLocalVideo,
} from "@/lib/storage";
import type { VideoKind } from "@/lib/types";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const kindParam = searchParams.get("kind");
    const kind: VideoKind | undefined =
      kindParam === "feed" || kindParam === "reel" ? kindParam : undefined;
    const videos = await listVideos(kind);
    return NextResponse.json({ videos });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load videos.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      const body = (await request.json()) as {
        public_id?: string;
        secure_url?: string;
        created_at?: string;
        duration?: number;
        title?: string;
        description?: string;
        kind?: string;
      };

      if (!body.public_id || !body.secure_url) {
        return NextResponse.json(
          { error: "Missing Cloudinary upload metadata." },
          { status: 400 }
        );
      }

      const kind: VideoKind = body.kind === "reel" ? "reel" : "feed";
      const item = await saveCloudinaryVideo({
        public_id: body.public_id,
        secure_url: body.secure_url,
        created_at: body.created_at,
        duration: Number(body.duration ?? 0),
        title: body.title ?? "",
        description: body.description ?? "",
        kind,
      });

      return NextResponse.json({ video: item }, { status: 201 });
    }

    if (getStorageBackend() === "cloudinary") {
      return NextResponse.json(
        { error: "Use direct Cloudinary upload in production mode." },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const videoFile = formData.get("video");
    const thumbnailEntry = formData.get("thumbnail");
    const title = String(formData.get("title") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const kindRaw = String(formData.get("kind") ?? "feed");
    const duration = Number(formData.get("duration") ?? 0);

    if (!(videoFile instanceof File) || videoFile.size === 0) {
      return NextResponse.json(
        { error: "Please select a video file to upload." },
        { status: 400 }
      );
    }

    if (!title) {
      return NextResponse.json(
        { error: "Video title is required." },
        { status: 400 }
      );
    }

    const kind: VideoKind = kindRaw === "reel" ? "reel" : "feed";
    const thumbnailFile =
      thumbnailEntry instanceof File && thumbnailEntry.size > 0
        ? thumbnailEntry
        : null;

    const item = await saveLocalVideo({
      title,
      description,
      kind,
      duration,
      videoFile,
      thumbnailFile,
    });

    return NextResponse.json({ video: item }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save video.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
