/**
 * Vercel Edge proxy: same-origin /api/* → Railway public API.
 *
 * Reads RAILWAY_API_ORIGIN from Vercel env (no git edit when Railway URL changes).
 * Falls back to the historical hostname if unset.
 */
export const config = { runtime: "edge" };

const DEFAULT_ORIGIN = "https://vaneindustries-production.up.railway.app";

const HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-connection",
  "transfer-encoding",
  "te",
  "trailer",
  "upgrade",
  "host",
]);

function upstreamOrigin() {
  const raw = process.env.RAILWAY_API_ORIGIN || DEFAULT_ORIGIN;
  return raw.replace(/\/+$/, "");
}

function buildTargetUrl(requestUrl) {
  const u = new URL(requestUrl);
  const suffix = u.pathname.replace(/^\/api/, "") || "/";
  const path = suffix.startsWith("/") ? suffix : `/${suffix}`;
  return `${upstreamOrigin()}${path}${u.search}`;
}

function forwardHeaders(incoming) {
  const out = new Headers();
  incoming.forEach((value, key) => {
    if (HOP_HEADERS.has(key.toLowerCase())) return;
    out.set(key, value);
  });
  return out;
}

export default async function handler(request) {
  const targetUrl = buildTargetUrl(request.url);
  const method = request.method || "GET";
  const headers = forwardHeaders(request.headers);

  /** @type {RequestInit} */
  const init = { method, headers, redirect: "manual" };

  if (method !== "GET" && method !== "HEAD" && request.body) {
    init.body = request.body;
    init.duplex = "half";
  }

  let upstream;
  try {
    upstream = await fetch(targetUrl, init);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return new Response(
      JSON.stringify({
        detail: `Upstream fetch failed: ${msg}. Check Vercel RAILWAY_API_ORIGIN and Railway deploy.`,
      }),
      { status: 502, headers: { "content-type": "application/json" } },
    );
  }

  const outHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (HOP_HEADERS.has(key.toLowerCase())) return;
    outHeaders.set(key, value);
  });

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: outHeaders,
  });
}
