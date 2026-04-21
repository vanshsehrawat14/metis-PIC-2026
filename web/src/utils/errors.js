/**
 * Map low-level browser/fetch errors to user-facing text + fix hints (live site).
 * Pass an Error, or a string (message text).
 */
export function userFacingMessage(maybe) {
  const msg = maybe instanceof Error ? maybe.message : String(maybe ?? "");
  if (/Failed to fetch|Load failed|NetworkError|Network request failed/i.test(msg)) {
    return (
      "Browser could not reach the API (network or CORS). " +
      "In Railway, set CORS_ALLOWED_ORIGINS to your exact Vercel origin, e.g. " +
      "https://metis-industries.vercel.app (no trailing slash), then redeploy the API. " +
      "In Vercel, set VITE_API_URL to your public Railway https URL, then redeploy the frontend. " +
      "Test the API: open your Railway /health in a new tab from this machine."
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
