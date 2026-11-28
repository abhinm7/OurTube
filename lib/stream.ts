/**
 * Derives a Cloudinary adaptive HLS (.m3u8) manifest URL from a stored MP4 URL
 * so browsers stream in small ~4s chunks (buffered ~10s ahead) instead of
 * waiting on a full progressive MP4 download.
 */
export function getHlsStreamUrl(videoUrl: string): string | null {
  if (!videoUrl) return null;
  if (videoUrl.includes(".m3u8")) return videoUrl;

  const marker = "/video/upload/";
  const idx = videoUrl.indexOf(marker);
  if (idx === -1 || !videoUrl.includes("res.cloudinary.com")) {
    return null;
  }

  const prefix = videoUrl.slice(0, idx + marker.length);
  let rest = videoUrl.slice(idx + marker.length);

  if (rest.startsWith("f_auto,q_auto/")) {
    rest = rest.slice("f_auto,q_auto/".length);
  }
  if (!rest.startsWith("sp_auto/")) {
    rest = `sp_auto/${rest}`;
  }

  const lastDot = rest.lastIndexOf(".");
  const lastSlash = rest.lastIndexOf("/");
  if (lastDot > lastSlash) {
    rest = `${rest.slice(0, lastDot)}.m3u8`;
  } else {
    rest = `${rest}.m3u8`;
  }

  return `${prefix}${rest}`;
}
