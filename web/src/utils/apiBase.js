/**
 * API origin for fetches.
 * - Local dev: VITE_API_URL unset -> `/api` (Vite proxy in vite.config.js -> FastAPI)
 * - Vercel production: VITE_API_URL = `/api` (vercel.json proxies to Railway)
 * - Direct production: VITE_API_URL = https://...up.railway.app
 */
function isVercelHosted() {
  if (typeof window === "undefined") {
    return false;
  }
  return window.location.hostname.endsWith(".vercel.app");
}

export function getApiBaseUrl() {
  if (isVercelHosted()) {
    return "/api";
  }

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
