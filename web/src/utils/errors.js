/**
 * Map low-level browser/fetch errors to user-facing text + fix hints (live site).
 * Pass an Error, or a string (message text).
 */
export function userFacingMessage(maybe) {
  const msg = maybe instanceof Error ? maybe.message : String(maybe ?? "");
  if (/timed out|timeout/i.test(msg)) {
    return (
      "API request timed out before the site finished booting. " +
      "The Railway service may still be starting, unhealthy, or the public domain may be stale. " +
      "Open the Railway /health endpoint directly from this machine, confirm it responds, " +
      "then make sure Vercel /api rewrites point at that public https URL."
    );
  }
  if (/Failed to fetch|Load failed|NetworkError|Network request failed/i.test(msg)) {
    return (
      "Browser could not reach the API (network or CORS). " +
      "First open the Railway /health endpoint directly; if it returns 502, fix the Railway service. " +
      "For Vercel, keep VITE_API_URL=/api so Vercel proxies API requests. " +
      "If calling Railway directly, set CORS_ALLOWED_ORIGINS to your exact Vercel origin, then redeploy the API. " +
      "Test the API directly by opening the Railway /health endpoint from this machine."
    );
  }
  if (/HTML instead of JSON|unexpected content type|Unexpected token </i.test(msg)) {
    return (
      "The frontend got HTML instead of JSON (usually `/api/*` hit the SPA, not Railway). " +
      "On Vercel use build command `npm run build` (not bare `vite build`) so `prebuild` can sync `web/vercel.json` from `RAILWAY_API_ORIGIN`. " +
      "Confirm `web/vercel.json` rewrites `/api/:path*` to your public Railway `https` origin, then redeploy."
    );
  }
  return msg;
}

/** Avoid raw fetch error strings in the scrolling ticker. */
export function sanitizeForTicker(text) {
  if (text == null) {
    return "";
  }
  const s = String(text);
  if (/failed to fetch|load failed|networkerror|network request failed/i.test(s)) {
    return "API unavailable";
  }
  return s;
}
