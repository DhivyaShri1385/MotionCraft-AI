const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8002";

export function apiUrl(path) {
  return new URL(path, `${API_BASE_URL}/`).toString();
}

export function uploadVideo(file, onProgress) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", apiUrl("/api/motion/upload"));
    request.responseType = "json";
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) resolve(request.response);
      else reject(new Error(request.response?.detail || `Upload failed (${request.status}).`));
    };
    request.onerror = () => reject(new Error("Could not reach the MotionCraft API."));
    request.onabort = () => reject(new Error("Upload was cancelled."));
    const body = new FormData();
    body.append("video", file);
    request.send(body);
  });
}

export async function processVideo(videoId) {
  const response = await fetch(apiUrl("/api/motion/process"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ video_id: videoId }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.detail || `Processing failed (${response.status}).`);
  return result;
}

export async function getRecentSession() {
  const response = await fetch(apiUrl("/api/motion/recent"));
  if (!response.ok) throw new Error(`Could not restore recent session (${response.status}).`);
  return response.json();
}
