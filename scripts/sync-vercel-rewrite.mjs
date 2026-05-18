#!/usr/bin/env node
/**
 * On Vercel (or when RAILWAY_API_ORIGIN is set locally), rewrite web/vercel.json
 * so /api/* proxies to the correct Railway public origin before the SPA fallback.
 *
 * Also emits the security-header block — Vercel ignores headers when the file is
 * overwritten, so we have to re-emit them here every build.
 *
 * Vite-only deploys do not reliably register web/api/*.js as Serverless routes;
 * the rewrite is the supported path for this repo.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const vercelPath = path.join(__dirname, "..", "web", "vercel.json");

// Vercel sets VERCEL=1 and VERCEL_ENV during builds; accept either so prebuild
// never silently skips when env names differ by CLI version.
const onVercel =
  process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV?.length);

if (!onVercel && !process.env.RAILWAY_API_ORIGIN) {
  process.exit(0);
}

const origin = (
  process.env.RAILWAY_API_ORIGIN ||
  "https://vaneindustries-production.up.railway.app"
).replace(/\/+$/, "");

// Security headers applied to every response served from Vercel's edge.
// Keep in lockstep with the static `web/vercel.json` so dev/preview deploys
// without the prebuild step still get them. The CSP allows inline scripts
// (Vite injects them) and Google Fonts; tighten further once we drop those.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
  {
    key: "Content-Security-Policy",
    value:
      "default-src 'self'; " +
      "script-src 'self' 'unsafe-inline'; " +
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
      "font-src 'self' https://fonts.gstatic.com data:; " +
      "img-src 'self' data: blob:; " +
      "connect-src 'self' https://*.sentry.io https://*.ingest.sentry.io; " +
      "object-src 'none'; " +
      "base-uri 'self'; " +
      "frame-ancestors 'none'; " +
      "form-action 'self'",
  },
];

const body = {
  rewrites: [
    { source: "/api/:path*", destination: `${origin}/:path*` },
    { source: "/(.*)", destination: "/index.html" },
  ],
  headers: [
    { source: "/(.*)", headers: securityHeaders },
    {
      source: "/assets/(.*)",
      headers: [
        { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
      ],
    },
  ],
};

fs.writeFileSync(vercelPath, JSON.stringify(body, null, 2) + "\n");
console.log("[sync-vercel-rewrite] /api/* ->", origin);
console.log("[sync-vercel-rewrite] security headers emitted");
