import type { Metadata } from "next";
import { headers } from "next/headers";
import { getVideoById } from "./storage";

async function resolveOrigin(): Promise<string | null> {
  try {
    const hdrs = await headers();
    const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
    if (!host) return null;
    const proto =
      hdrs.get("x-forwarded-proto") ||
      (host.startsWith("localhost") || host.startsWith("127.0.0.1")
        ? "http"
        : "https");
    return `${proto}://${host}`;
  } catch {
    return null;
  }
}

export async function buildVideoMetadata(
  id: string,
  routePrefix: "/watch" | "/reels"
): Promise<Metadata> {
  const [video, origin] = await Promise.all([
    getVideoById(id),
    resolveOrigin(),
  ]);

  const metadataBase = origin ? new URL(origin) : undefined;

  if (!video) {
    return {
      metadataBase,
      title: "Video not found · GouthamFlix",
      description: "Watch videos and shorts on GouthamFlix.",
    };
  }

  const creator = video.authorName || "GouthamFlix";
  const description =
    video.description?.trim() ||
    `Watch "${video.title}" by ${creator} on GouthamFlix.`;

  const pageUrl = origin
    ? `${origin}${routePrefix}/${video.id}`
    : `${routePrefix}/${video.id}`;

  let imageUrl: string | undefined;
  if (video.thumbnailUrl) {
    if (video.thumbnailUrl.startsWith("http")) {
      imageUrl = video.thumbnailUrl;
    } else if (origin) {
      imageUrl = `${origin}${video.thumbnailUrl}`;
    } else {
      imageUrl = video.thumbnailUrl;
    }
  }

  const isReel = video.kind === "reel";
  const width = 720;
  const height = isReel ? 1280 : 405;

  return {
    metadataBase,
    title: `${video.title} · GouthamFlix`,
    description,
    openGraph: {
      title: video.title,
      description,
      url: pageUrl,
      siteName: "GouthamFlix",
      type: "video.other",
      images: imageUrl
        ? [
            {
              url: imageUrl,
              secureUrl: imageUrl.startsWith("https://") ? imageUrl : undefined,
              width,
              height,
              alt: video.title,
              type: "image/jpeg",
            },
          ]
        : undefined,
      videos: [
        {
          url: video.videoUrl,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: video.title,
      description,
      images: imageUrl ? [imageUrl] : undefined,
    },
  };
}
