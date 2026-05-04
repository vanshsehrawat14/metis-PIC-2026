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
      "then make sure VITE_API_URL matches that exact public https URL."
    );
  }
  if (/Failed to fetch|Load failed|NetworkError|Network request failed/i.test(msg)) {
    return (
      "Browser could not reach the API (network or CORS). " +
      "Set Railway CORS_ALLOWED_ORIGINS to your exact frontend origin (for example your " +
      "Cloudflare Pages URL or local dev URL), then redeploy the API. " +
      "Set VITE_API_URL on the frontend to the public Railway https URL, then redeploy the site. " +
      "Test the API directly by opening the Railway /health endpoint from this machine."
    );
  }
  if (/HTML instead of JSON|unexpected content type|Unexpected token </i.test(msg)) {
    return (
      "The frontend reached the wrong origin or hit an SPA rewrite instead of the API. " +
      "Check VITE_API_URL, confirm /api/* points to Railway, and make sure asset/API paths are excluded from SPA fallbacks."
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
