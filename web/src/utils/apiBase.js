/**
 * API origin for fetches.
 * - Local dev: VITE_API_URL unset -> `/api` (Vite proxy in vite.config.js -> FastAPI)
 * - Vercel production: always `/api` so `vercel.json` rewrites hit Railway
 *   (baked via VITE_BUILD_ON_VERCEL for custom domains + dashboard env overrides)
 * - Direct production (e.g. Cloudflare Pages): VITE_API_URL = https://...up.railway.app
 */
function isVercelPreviewHostname() {
  if (typeof window === "undefined") {
    return false;
  }
  return window.location.hostname.endsWith(".vercel.app");
}

export function getApiBaseUrl() {
  // All builds produced on Vercel (incl. custom domains): ignore dashboard
  // VITE_API_URL overrides and stay same-origin — avoids 502/CORS to Railway.
  if (import.meta.env.VITE_BUILD_ON_VERCEL) {
    return "/api";
  }
  if (isVercelPreviewHostname()) {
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
