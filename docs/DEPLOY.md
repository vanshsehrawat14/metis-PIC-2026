# Vane — Deploying to Production

This document walks through the one-time setup for hosting Vane publicly with
persistence, shareable run URLs, and error tracking.

Stack:

```
  Vercel (React SPA)
          │
          ▼  /api/*
  Railway (FastAPI)
          │
          ▼
  Supabase (Postgres + Storage)
          │
          ▼
  Sentry (errors)
```

All components have free tiers sufficient for the pitch window.

### Operator quick triage (when the SPA says “API offline”)

1. Open **`https://<Railway-public-host>/ready`** in a browser (copy host from
   Railway → service → **Networking**). Must be **200** JSON. If you get Railway’s
   HTML error page, fix **target port vs `PORT`** and/or deploy health **before**
   touching Vercel or Supabase.
2. Set **Vercel** `RAILWAY_API_ORIGIN` to that same host; **Build command** =
   **`npm run build`** (runs `prebuild` → syncs `web/vercel.json`).
3. **Supabase** keys only affect persistence and `/health` reachability — they do
   not fix Railway edge **502** / “failed to respond” from a wrong port.

---

## 1. Supabase — persistence

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. Open the SQL editor and paste the contents of
   [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql).
   Run it. You should see three tables (`runs`, `conversations`,
   `scenario_library`) plus one storage bucket (`exports`).
3. From the project settings, copy:
   - **Project URL** → `SUPABASE_URL`
   - **`service_role` secret** (Settings → API) → `SUPABASE_SERVICE_KEY`
   > Important: use the `service_role` key, not the `anon` key. The backend
   > is the only caller and this key bypasses RLS so we don't need per-row
   > policies for the pitch deploy.
4. Seed the scenario library locally:
   ```bash
   # requires SUPABASE_URL + SUPABASE_SERVICE_KEY in .env
   python supabase/seed.py
   ```
   You should see five scenarios upserted: Super Bowl LVIII, UFC 306,
   CES 2026, F1 Las Vegas GP, Raiders Sunday.

---

## 2. Railway — FastAPI backend

1. Create a new project at [railway.app/new](https://railway.app/new) and
   connect this GitHub repo.
2. Railway will auto-detect the [`Dockerfile`](../Dockerfile) and
   [`railway.toml`](../railway.toml). Confirm the build uses the Dockerfile.
3. In the Railway service settings, add environment variables:
   - `ANTHROPIC_API_KEY` (required for `/chat`)
   - `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (required for persistence)
   - `CORS_ALLOWED_ORIGINS` — only needed for direct browser-to-Railway calls.
     Use your exact frontend origin, e.g. `https://vane-industries.vercel.app`.
   - `SENTRY_DSN` (optional)
   - `TICKETMASTER_API_KEY` (optional)
   - **`PORT`** — Railway usually injects this automatically. Only set it manually
     if you intentionally pin the process to a fixed port (see **PORT / target
     port** below); it must match whatever the **public domain target port** is.
4. Deploy. The deploy healthcheck uses **`GET /ready`** (see `railway.toml`); it
   should go green quickly because `/ready` does not wait on `EngineBridge`.
   Full engine load is logged: `EngineBridge initialization starting...` then
   `EngineBridge ready with N venues`.
5. Note the generated URL (looks like `vane-api-production.up.railway.app`).
   This is the Railway API URL used by the Vercel `/api` rewrite.

### Railway: `PORT`, target port, and “Application failed to respond”

The Docker image runs uvicorn with **`--host 0.0.0.0 --port ${PORT:-8080}`** (see
root [`Dockerfile`](../Dockerfile)). Railway’s edge must reach **the same TCP
port** the process listens on.

If you see Railway’s HTML error **“Application failed to respond”** or **502**
from `https://<service>.up.railway.app/health`, common causes are:

1. **Target port mismatch** — The public domain’s **target port** in **Networking**
   must equal the port **uvicorn actually binds** (see deploy logs:
   `Uvicorn running on http://0.0.0.0:XXXX`). It must also match **`PORT`** in
   Railway Variables if you set `PORT` explicitly.
   - **Real incident:** domain target was **3000** while `PORT=8080` and logs showed
     uvicorn on **8080**. The browser and `curl` to `https://…up.railway.app/ready`
     showed Railway’s HTML **“Application failed to respond”** even though the
     container was healthy — the edge was routing to the wrong TCP port.
   - **Fix:** set Networking **target port** to that same `XXXX` (e.g. **8080**),
     or change `PORT` and target together, then redeploy.
   - Official reference:
   [Application failed to respond](https://docs.railway.app/networking/troubleshooting/application-failed-to-respond).
2. **Crash before bind** — Check **Deploy logs** for a Python traceback (missing
   env, import error, etc.). Fix and redeploy.
3. **Slow import before bind** — The API defers importing `EngineBridge` (and thus
   SciPy) until after the process is up; if you still see timeouts, check vCPU /
   memory limits and deploy logs for OOM (`Killed`, exit `137`).

**Probes:** `GET /ready` is intentionally cheap (no engine). `GET /health`
includes `venues_loaded` (0 while the background `EngineBridge` task is still
running). Simulation and venue routes return **503** with a short message until
the engine is ready.

> Local docker test:
> ```bash
> docker build -t vane-api .
> docker run -p 8000:8000 --env-file .env vane-api
> curl http://localhost:8000/health
> ```

---

## 3. Vercel — React SPA

Current production frontend hosting uses Vercel. Use:

- **Framework preset**: Vite
- **Root directory**: `web`
- **Build command**: `npm run build` (**required** — do not use bare `vite build` on
  Vercel or `prebuild` will not run and `/api` may fall through to the SPA HTML).
- **Output directory**: `dist`
- **Frontend API base**: keep `VITE_API_URL=/api` (or leave unset in the dashboard
  so committed `web/.env.production` wins).
- **`RAILWAY_API_ORIGIN`** (recommended on Vercel): your **public Railway HTTPS origin**
  with **no path and no trailing slash**, e.g. `https://vaneindustries-production.up.railway.app`.
  On Vercel, `npm run build` runs **`prebuild`** → [`scripts/sync-vercel-rewrite.mjs`](../scripts/sync-vercel-rewrite.mjs),
  which rewrites **`web/vercel.json`** so `/api/:path*` proxies to that origin **before**
  the SPA fallback. If unset, the script uses the same default hostname committed in the repo.

`web/vercel.json` maps `/api/*` → Railway, then falls back to `index.html` for the SPA.
**All Vercel builds** set `import.meta.env.VITE_BUILD_ON_VERCEL` (see `web/vite.config.js`)
so the browser **always** calls same-origin `/api` (including custom domains), even if
a full Railway URL was set in the Vercel UI. Do not use a `*.railway.internal` hostname.

If you choose to call Railway directly from the browser instead of using the
Vercel `/api` proxy, set Railway `CORS_ALLOWED_ORIGINS` to the exact Vercel
origin, for example `https://vane-industries.vercel.app`, then redeploy Railway.

### New Vercel project or rename (e.g. Metis → Vane)

Renaming or recreating the **Vercel** project does **not** change your **Railway**
public URL — but creating a **new** Railway service usually gives a **new**
`*.up.railway.app` hostname. The repo’s default `web/vercel.json` may still point at
an old host, which yields **502** / “Application failed to respond” in the UI.

1. **Railway** → API service → **Settings → Networking** → copy the **public**
   HTTPS origin (no path, no trailing `/`).
2. **Vercel** → Project → **Settings → Environment Variables** → set
   **`RAILWAY_API_ORIGIN`** to that exact value (Production + Preview if you use both).
3. Confirm **Root Directory** = `web` and **Build Command** = **`npm run build`** (not
   bare `vite build`).
4. **Redeploy** the Vercel project. The build logs should show
   `[sync-vercel-rewrite] /api/* -> https://…`.
5. Open the Railway URL in a browser: `https://<that-host>/ready` should return **200**
   JSON before you trust the SPA.

### Legacy Cloudflare Pages Notes

1. Create a Pages project at [dash.cloudflare.com](https://dash.cloudflare.com) →
   Workers & Pages → Create → Pages.
2. Connect the repo. Build settings:
   - **Framework preset**: `None` (Vite)
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Root directory**: `web`
   - **Deploy command**: **leave empty** (do not set `npx wrangler deploy`).
     Git-connected Pages uploads `dist` for you after the build. Running
     `wrangler deploy` targets **Workers** and fails with “Missing entry-point”
     for this SPA. Optional `web/wrangler.toml` is for metadata/vars only.

   If your project already has a deploy command set, open **Settings → Builds &
   deployments** and **clear** the deploy command field, then redeploy.

   **Do not** “fix” this by switching to `npx wrangler deploy` or
   `npx wrangler deploy --assets=./dist`. That path targets **Cloudflare
   Workers**, not the standard **Pages** publish step. Wrangler even warns:
   *“use `wrangler pages deploy` instead”* — your Git-connected project should
   not need either if the deploy command is empty.

   If the UI **refuses** an empty deploy command, use a **Pages** command — not
   `npx wrangler deploy` and not `npx wrangler deploy --assets=./dist` (those are
   **Workers**; Wrangler will error: *“run `wrangler pages deploy` instead”*):

   `npm run deploy:pages`

   (defined in `web/package.json` as
   `npx wrangler pages deploy dist --project-name=vane-industries`). The
   `--project-name` must **exactly match** your Pages project name in the
   Cloudflare dashboard; rename the flag if your project is different.

   Git-connected Cloudflare builds are usually pre-authenticated for Wrangler; if
   a token is required, add a `CLOUDFLARE_API_TOKEN` secret in the project.
3. Environment variables (build & runtime), if the dashboard allows them:
   - `VITE_API_URL` → `https://<your-service>.up.railway.app` (no trailing slash)
   - `VITE_SENTRY_DSN` (optional)

   If Cloudflare greys out variables (Workers + static assets), the frontend
   still works: **`web/.env.production`** is committed with the public Railway
   URL and Vite bakes it in at `npm run build`. Update that file when the API
   hostname changes.

4. The browser calls the Railway API **directly** in production (`api.js` uses
   `VITE_API_URL`). Ensure Railway `CORS_ALLOWED_ORIGINS` includes your
   `*.pages.dev` URL and later `https://vane.industries`.
5. Deploy. First build takes ~3 minutes.
6. Verify at `https://<project>.pages.dev`:
   - landing page shows the canonical scenario strip (means Supabase is reachable)
   - click one, press Run, confirm the browser URL updates to `/runs/<uuid>`
   - open that URL in an incognito window — should render the same result

SPA routing is handled by [`web/public/_redirects`](../web/public/_redirects)
so deep links like `/runs/abc-123` resolve correctly on refresh.

Once Pages is live, go back to Railway and pin `CORS_ALLOWED_ORIGINS` to the
Pages URL.

---

## 4. Sentry (optional but recommended)

1. Create a project at [sentry.io](https://sentry.io). Pick "Python / FastAPI"
   for the backend project and "React" for the frontend project.
2. Copy each project's DSN.
3. In Railway, set `SENTRY_DSN` to the backend DSN.
4. In Vercel, set `VITE_SENTRY_DSN` to the frontend DSN.
5. Redeploy both.

To force a test error and confirm both sides are wired, visit
`/__sentry-test` (not implemented by default — you can add a throw in a dev
build if you want to see it catch).

---

## 5. Custom domain (optional)

- Vercel: Project → Settings → Domains → add `vane.yourdomain.com`.
- Railway: Service → Settings → Custom domain → add
  `api.vane.yourdomain.com`. Update Vercel **`RAILWAY_API_ORIGIN`** (then redeploy
  the frontend so `prebuild` refreshes `web/vercel.json`) if the public API hostname changes.

---

## Verification checklist

After Supabase, Railway, Vercel, and optional Sentry are configured:

1. `GET https://<railway-host>/ready` returns **200** JSON with `"status":"ready"`
   (confirms edge → container port wiring before the engine finishes loading).
2. `GET https://<railway-host>/health` returns `venues_loaded` ≥ 1,
   `persistence.configured: true` when Supabase is set,
   `persistence.reachable: true`, and `intelligence.available: true` when the
   Anthropic key is set.
3. From the SPA, running a simulation produces a `/runs/<uuid>` URL.
4. Opening that URL in an incognito window renders the same scenario.
5. Chat survives a full page refresh (localStorage carries the
   `conversation_id`; backend rehydrates from Supabase).
6. Sentry receives a forced error (if configured).
7. The landing page shows all five canonical scenarios from the seed.
8. On a phone-sized viewport, the landing page lets you reach venue selection,
   event type, and `Run simulation` without getting trapped in an inner scroll
   pane. This is the pre-launch check for QR-based access.
