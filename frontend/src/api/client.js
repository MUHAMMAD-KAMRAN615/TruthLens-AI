const API_BASE = (import.meta.env.VITE_API_BASE || "http://127.0.0.1:8000").replace(/\/+$/, "");

export async function checkHealth({ signal } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/health`, { signal });
  if (!res.ok) throw new Error("Backend is offline");
  return res.json();
}

export async function analyzeText(text, { signal } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/predict/text`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Text analysis failed");
  }
  return res.json();
}

export function analyzeVideo(file, { signal, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Upload cancelled", "AbortError"));
      return;
    }

    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append("file", file);

    const cleanup = () => {
      if (signal) signal.removeEventListener("abort", onAbort);
    };
    const onAbort = () => xhr.abort();
    if (signal) signal.addEventListener("abort", onAbort, { once: true });

    xhr.open("POST", `${API_BASE}/api/v1/predict/video`);

    xhr.upload.onprogress = (event) => {
      if (!onProgress) return;
      if (event.lengthComputable && event.total > 0) {
        const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress({
          phase: percent >= 100 ? "analyzing" : "uploading",
          loaded: event.loaded,
          total: event.total,
          percent,
        });
      } else {
        onProgress({ phase: "uploading", loaded: event.loaded, total: null, percent: null });
      }
    };

    xhr.upload.onload = () => {
      if (onProgress) {
        onProgress({
          phase: "analyzing",
          loaded: file?.size ?? null,
          total: file?.size ?? null,
          percent: 100,
        });
      }
    };

    xhr.onload = () => {
      cleanup();
      let payload = null;
      try {
        payload = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        payload = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(payload);
      } else {
        reject(new Error(payload?.detail || `Video analysis failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(new Error("Could not reach the backend server. Check that FastAPI is running."));
    };

    xhr.onabort = () => {
      cleanup();
      reject(new DOMException("Upload cancelled", "AbortError"));
    };

    xhr.send(formData);
  });
}

export async function getHistory(limit = 100, { signal } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/history?limit=${limit}`, { signal });
  if (!res.ok) throw new Error("Failed to load history");
  return res.json();
}

export async function getCheckById(id, { signal } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/history/${id}`, { signal });
  if (!res.ok) throw new Error("Failed to load verification details");
  return res.json();
}

export async function deleteCheck(id, { signal } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/history/${id}`, {
    method: "DELETE",
    signal,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Failed to delete verification record");
  }
  return res.json();
}

export async function getStats({ signal } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/stats`, { signal });
  if (!res.ok) throw new Error("Failed to load stats");
  return res.json();
}

export async function getAnalytics(days = 7, { signal } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/analytics?days=${days}`, { signal });
  if (!res.ok) throw new Error("Failed to load analytics");
  return res.json();
}

export async function getLiveHeadlines(limit = 20, refresh = false, { signal } = {}) {
  const res = await fetch(
    `${API_BASE}/api/v1/headlines/live?limit=${limit}&refresh=${refresh}`,
    { signal }
  );
  if (!res.ok) throw new Error("Failed to load live headlines");
  return res.json();
}