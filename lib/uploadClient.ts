import type { StorageBackend, VideoItem, VideoKind } from "./types";

export async function inspectVideoFile(file: File): Promise<{
  duration: number;
  thumbnailBlob: Blob | null;
  previewUrl: string | null;
}> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    let settled = false;
    const finish = (duration: number, thumbnailBlob: Blob | null) => {
      if (settled) return;
      settled = true;
      const previewUrl = thumbnailBlob
        ? URL.createObjectURL(thumbnailBlob)
        : null;
      URL.revokeObjectURL(objectUrl);
      resolve({ duration, thumbnailBlob, previewUrl });
    };

    const timeout = setTimeout(() => {
      finish(Number.isFinite(video.duration) ? video.duration : 0, null);
    }, 6000);

    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const seekTarget = duration > 1.5 ? 1 : Math.max(0, duration * 0.25);
      video.currentTime = seekTarget;
    };

    video.onseeked = () => {
      clearTimeout(timeout);
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      try {
        const width = video.videoWidth || 640;
        const height = video.videoHeight || 360;
        const scale = Math.min(1, 720 / Math.max(width, height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          finish(duration, null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => finish(duration, blob),
          "image/jpeg",
          0.82
        );
      } catch {
        finish(duration, null);
      }
    };

    video.onerror = () => {
      clearTimeout(timeout);
      finish(0, null);
    };
  });
}

function uploadWithProgress(
  url: string,
  formData: FormData,
  onProgress: (percent: number) => void
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText });
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.send(formData);
  });
}

export async function uploadVideoAsset(params: {
  backend: StorageBackend;
  videoFile: File;
  title: string;
  description: string;
  kind: VideoKind;
  duration: number;
  thumbnailBlob?: Blob | null;
  onProgress: (percent: number) => void;
}): Promise<VideoItem> {
  const {
    backend,
    videoFile,
    title,
    description,
    kind,
    duration,
    thumbnailBlob,
    onProgress,
  } = params;

  if (backend === "cloudinary") {
    const sigRes = await fetch("/api/admin/upload-signature", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, description, kind, duration }),
    });
    if (!sigRes.ok) {
      const errData = (await sigRes.json().catch(() => ({}))) as {
        error?: string;
      };
      throw new Error(errData.error || "Failed to authorize upload.");
    }
    const sig = (await sigRes.json()) as {
      cloudName: string;
      apiKey: string;
      timestamp: number;
      signature: string;
      folder: string;
      tags: string;
      context: string;
    };

    const cloudForm = new FormData();
    cloudForm.append("file", videoFile);
    cloudForm.append("api_key", sig.apiKey);
    cloudForm.append("timestamp", String(sig.timestamp));
    cloudForm.append("signature", sig.signature);
    cloudForm.append("folder", sig.folder);
    cloudForm.append("tags", sig.tags);
    cloudForm.append("context", sig.context);

    const cloudRes = await uploadWithProgress(
      `https://api.cloudinary.com/v1_1/${sig.cloudName}/video/upload`,
      cloudForm,
      onProgress
    );

    if (cloudRes.status < 200 || cloudRes.status >= 300) {
      let detail = `Cloudinary upload failed (${cloudRes.status}).`;
      try {
        const errJson = JSON.parse(cloudRes.body) as {
          error?: { message?: string };
        };
        if (errJson.error?.message) {
          detail = errJson.error.message;
        }
      } catch {
        // Keep fallback message
      }
      throw new Error(detail);
    }

    const cloudJson = JSON.parse(cloudRes.body) as {
      public_id: string;
      secure_url: string;
      created_at?: string;
      duration?: number;
    };

    const regRes = await fetch("/api/videos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        public_id: cloudJson.public_id,
        secure_url: cloudJson.secure_url,
        created_at: cloudJson.created_at,
        duration: cloudJson.duration ?? duration,
        title,
        description,
        kind,
      }),
    });
    if (!regRes.ok) {
      const errData = (await regRes.json().catch(() => ({}))) as {
        error?: string;
      };
      throw new Error(errData.error || "Failed to register uploaded video.");
    }
    const regData = (await regRes.json()) as { video: VideoItem };
    return regData.video;
  }

  const localForm = new FormData();
  localForm.append("video", videoFile);
  localForm.append("title", title.trim());
  localForm.append("description", description.trim());
  localForm.append("kind", kind);
  localForm.append("duration", String(Math.round(duration)));
  if (thumbnailBlob) {
    localForm.append("thumbnail", thumbnailBlob, "thumb.jpg");
  }

  const res = await uploadWithProgress("/api/videos", localForm, onProgress);
  if (res.status < 200 || res.status >= 300) {
    const parsed = JSON.parse(res.body || "{}") as { error?: string };
    throw new Error(parsed.error || "Upload failed.");
  }
  const parsed = JSON.parse(res.body) as { video: VideoItem };
  return parsed.video;
}
