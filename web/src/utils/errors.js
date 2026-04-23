/**
 * Map low-level browser/fetch errors to user-facing text + fix hints (live site).
 * Pass an Error, or a string (message text).
 */
export function userFacingMessage(maybe) {
  const msg = maybe instanceof Error ? maybe.message : String(maybe ?? "");
  if (/Failed to fetch|Load failed|NetworkError|Network request failed/i.test(msg)) {
    return (
      "Browser could not reach the API (network or CORS). " +
      "Set Railway CORS_ALLOWED_ORIGINS to your exact frontend origin (for example your " +
      "Cloudflare Pages URL or local dev URL), then redeploy the API. " +
      "Set VITE_API_URL on the frontend to the public Railway https URL, then redeploy the site. " +
      "Test the API directly by opening the Railway /health endpoint from this machine."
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
