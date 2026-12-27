const API_BASE = (import.meta.env.VITE_API_BASE || "http://127.0.0.1:8000").replace(/\/+$/, "");
const TOKEN_KEY = "truthlens_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function authHeaders(extra = {}) {
  const token = getToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
}

async function handleResponse(res, fallbackMsg, { notifyOn401 = true } = {}) {
  if (res.status === 401 && notifyOn401) {
    setToken(null);
    window.dispatchEvent(new Event("truthlens:unauthorized"));
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || fallbackMsg);
  }
  return res.json();
}

async function downloadProtectedFile(path, fallbackName) {
  const res = await fetch(`${API_BASE}${path}`, { headers: authHeaders() });
  if (res.status === 401) {
    setToken(null);
    window.dispatchEvent(new Event("truthlens:unauthorized"));
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Download failed");
  }
  const blob = await res.blob();
  const cd = res.headers.get("content-disposition") || "";
  const match = cd.match(/filename="?([^"]+)"?/i);
  const filename = match ? match[1] : fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// --- Auth & Password Reset ---

export async function signup({ username, email, password }) {
  const res = await fetch(`${API_BASE}/api/v1/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, email, password }),
  });
  const data = await handleResponse(res, "Signup failed", { notifyOn401: false });
  setToken(data.access_token);
  return data.user;
}

export async function login({ email, password }) {
  const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await handleResponse(res, "Invalid email or password", { notifyOn401: false });
  setToken(data.access_token);
  return data.user;
}

export async function forgotPassword({ email }) {
  const res = await fetch(`${API_BASE}/api/v1/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  return handleResponse(res, "Could not request password reset", { notifyOn401: false });
}

export async function resetPassword({ email, token, new_password }) {
  const res = await fetch(`${API_BASE}/api/v1/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, token, new_password }),
  });
  return handleResponse(res, "Password reset failed", { notifyOn401: false });
}

export async function getCurrentUser() {
  const res = await fetch(`${API_BASE}/api/v1/auth/me`, { headers: authHeaders() });
  return handleResponse(res, "Session expired");
}

export async function updateProfile({ username, email }) {
  const res = await fetch(`${API_BASE}/api/v1/auth/profile`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ username, email }),
  });
  return handleResponse(res, "Failed to update profile");
}

export async function changePassword({ current_password, new_password }) {
  const res = await fetch(`${API_BASE}/api/v1/auth/change-password`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ current_password, new_password }),
  });
  return handleResponse(res, "Failed to change password");
}

export function logout() {
  setToken(null);
}

// --- Public ---

export async function checkHealth({ signal } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/health`, { signal });
  if (!res.ok) throw new Error("Backend is offline");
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

// --- Detection & Private History ---

export async function analyzeText(text, { signal } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/predict/text`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ text }),
    signal,
  });
  return handleResponse(res, "Text analysis failed");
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
    const token = getToken();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);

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
      if (xhr.status === 401) {
        setToken(null);
        window.dispatchEvent(new Event("truthlens:unauthorized"));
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
  const res = await fetch(`${API_BASE}/api/v1/history?limit=${limit}`, {
    headers: authHeaders(),
    signal,
  });
  return handleResponse(res, "Failed to load history");
}

export async function getCheckById(id, { signal } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/history/${id}`, {
    headers: authHeaders(),
    signal,
  });
  return handleResponse(res, "Failed to load verification details");
}

export async function deleteCheck(id, { signal } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/history/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
    signal,
  });
  return handleResponse(res, "Failed to delete verification record");
}

export async function getStats({ signal } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/stats`, {
    headers: authHeaders(),
    signal,
  });
  return handleResponse(res, "Failed to load stats");
}

export async function getAnalytics(days = 7, { signal } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/analytics?days=${days}`, {
    headers: authHeaders(),
    signal,
  });
  return handleResponse(res, "Failed to load analytics");
}

// --- Reports & Feedback ---

export async function submitReport({ check_id, report_type, description }) {
  const res = await fetch(`${API_BASE}/api/v1/reports`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ check_id, report_type, description }),
  });
  return handleResponse(res, "Failed to submit report");
}

export async function submitFeedback({ check_id = null, rating, comment = "" }) {
  const res = await fetch(`${API_BASE}/api/v1/feedback`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ check_id, rating, comment }),
  });
  return handleResponse(res, "Failed to submit feedback");
}

// --- Admin Endpoints ---

export async function getAdminUsers(search = "") {
  const res = await fetch(
    `${API_BASE}/api/v1/admin/users?search=${encodeURIComponent(search)}`,
    { headers: authHeaders() }
  );
  return handleResponse(res, "Failed to load users");
}

export async function updateAdminUserStatus(userId, status) {
  const res = await fetch(`${API_BASE}/api/v1/admin/users/${userId}/status`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ status }),
  });
  return handleResponse(res, "Failed to update user status");
}

export async function updateAdminUserRole(userId, role) {
  const res = await fetch(`${API_BASE}/api/v1/admin/users/${userId}/role`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ role }),
  });
  return handleResponse(res, "Failed to update user role");
}

export async function deleteAdminUser(userId) {
  const res = await fetch(`${API_BASE}/api/v1/admin/users/${userId}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  return handleResponse(res, "Failed to delete user");
}

export async function getAdminAnalytics(days = 14) {
  const res = await fetch(`${API_BASE}/api/v1/admin/analytics?days=${days}`, {
    headers: authHeaders(),
  });
  return handleResponse(res, "Failed to load system analytics");
}

export function downloadAdminCsv() {
  return downloadProtectedFile("/api/v1/admin/analytics/export", "truthlens_report.csv");
}

export async function getAdminConfig() {
  const res = await fetch(`${API_BASE}/api/v1/admin/config`, { headers: authHeaders() });
  return handleResponse(res, "Failed to load model config");
}

export async function updateAdminConfig(config) {
  const res = await fetch(`${API_BASE}/api/v1/admin/config`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(config),
  });
  return handleResponse(res, "Failed to update model config");
}

export async function getAdminReports() {
  const res = await fetch(`${API_BASE}/api/v1/admin/reports`, { headers: authHeaders() });
  return handleResponse(res, "Failed to load reports");
}

export async function updateAdminReportStatus(reportId, status) {
  const res = await fetch(`${API_BASE}/api/v1/admin/reports/${reportId}`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ status }),
  });
  return handleResponse(res, "Failed to update report status");
}

export async function getAdminLogs(limit = 100) {
  const res = await fetch(`${API_BASE}/api/v1/admin/logs?limit=${limit}`, {
    headers: authHeaders(),
  });
  return handleResponse(res, "Failed to load audit logs");
}

export function downloadAdminBackup() {
  return downloadProtectedFile("/api/v1/admin/backup", "truthlens_backup.db");
}