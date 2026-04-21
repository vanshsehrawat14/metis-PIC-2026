/**
 * API origin for fetches.
 * - Local dev: VITE_API_URL unset → `/api` (Vite proxy in vite.config.js → FastAPI)
 * - Production: VITE_API_URL = https://…up.railway.app → same-origin paths hit Railway
 */
export function getApiBaseUrl() {
  const u = import.meta.env.VITE_API_URL;
  if (typeof u === "string" && u.trim()) {
    return u.trim().replace(/\/$/, "");
  }
  return "/api";
}

/** Full URL for a path like `/health` or `/simulate`. */
export function apiUrl(path) {
  const p = path.startsWith("/") ? path : `/${path}`;
  const base = getApiBaseUrl();
  if (base.startsWith("http://") || base.startsWith("https://")) {
    return `${base}${p}`;
  }
  return `${base}${p}`;
}
