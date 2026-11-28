import Hls from "hls.js";
import { getHlsStreamUrl } from "./stream";

export interface AttachStreamOptions {
  onDuration?: (duration: number) => void;
  onManifestReady?: () => void;
}

/**
 * Attaches adaptive HLS chunked streaming (~10s buffer window) when supported,
 * and falls back transparently to direct MP4 range streaming if needed.
 */
export function attachVideoStream(
  videoEl: HTMLVideoElement,
  mp4Url: string,
  options: AttachStreamOptions = {}
): () => void {
  const hlsUrl = getHlsStreamUrl(mp4Url);
  let hls: Hls | null = null;
  let fellBack = false;
  let destroyed = false;

  const fallbackToMp4 = () => {
    if (destroyed || fellBack) return;
    fellBack = true;
    if (hls) {
      hls.destroy();
      hls = null;
    }
    videoEl.src = mp4Url;
    videoEl.load();
  };

  if (hlsUrl && Hls.isSupported()) {
    hls = new Hls({
      maxBufferLength: 10,
      maxMaxBufferLength: 20,
      maxBufferSize: 20 * 1000 * 1000,
      backBufferLength: 15,
      enableWorker: true,
      startLevel: -1,
    });

    hls.loadSource(hlsUrl);
    hls.attachMedia(videoEl);

    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      if (!destroyed) {
        options.onManifestReady?.();
      }
    });

    hls.on(Hls.Events.LEVEL_LOADED, (_event, data) => {
      const total = data.details?.totalduration;
      if (!destroyed && typeof total === "number" && Number.isFinite(total) && total > 0) {
        options.onDuration?.(total);
      }
    });

    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (data.fatal) {
        fallbackToMp4();
      }
    });
  } else if (
    hlsUrl &&
    videoEl.canPlayType("application/vnd.apple.mpegurl")
  ) {
    videoEl.src = hlsUrl;
    const onNativeError = () => fallbackToMp4();
    videoEl.addEventListener("error", onNativeError, { once: true });
    return () => {
      destroyed = true;
      videoEl.removeEventListener("error", onNativeError);
      videoEl.removeAttribute("src");
      videoEl.load();
    };
  } else {
    videoEl.src = mp4Url;
    options.onManifestReady?.();
  }

  return () => {
    destroyed = true;
    if (hls) {
      hls.destroy();
      hls = null;
    }
    videoEl.removeAttribute("src");
    videoEl.load();
  };
}
