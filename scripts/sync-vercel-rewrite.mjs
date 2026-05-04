#!/usr/bin/env node
/**
 * On Vercel (or when RAILWAY_API_ORIGIN is set locally), rewrite web/vercel.json
 * so /api/* proxies to the correct Railway public origin before the SPA fallback.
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

const body = {
  rewrites: [
    { source: "/api/:path*", destination: `${origin}/:path*` },
    { source: "/(.*)", destination: "/index.html" },
  ],
};

fs.writeFileSync(vercelPath, JSON.stringify(body, null, 2) + "\n");
console.log("[sync-vercel-rewrite] /api/* ->", origin);
