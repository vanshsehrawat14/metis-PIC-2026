# Vane Industries - Decision Intelligence for Venue Operations

Vane is an operations intelligence platform for high-density venues. It turns an event scenario into a queueing-network simulation, stress test, and operational recommendation for arena, stadium, convention, and live-event teams.

The product is built as a startup-grade web application: React frontend, FastAPI backend, Supabase persistence, optional Sentry observability, and an Anthropic-powered intelligence layer that calls the simulation engine through backend tools.

## What Vane Does

Operators describe or configure an event:

> Sold-out fight at T-Mobile Arena, 110 F forecast, one transit line down, average ticket price $225.

Vane resolves the venue model, weather/traffic context when available, service-rate assumptions, and attendance economics. It then runs:

- A 1,000-trial Monte Carlo queueing-network simulation.
- A temporal event lifecycle simulation for arrival, in-event circulation, and egress.
- What-if comparisons for gate closures, staffing changes, and section disruptions.
- Stress tests for gate failure, extreme heat, transit shutdown, staffing cuts, mass egress, and compound failures.

The output includes wait-time bands, bottleneck nodes, Human Experience Score, safety risk, downside-at-risk revenue, demand/pricing constraints, and ranked operational recommendations.

## Quick Start

```bash
pip install -r requirements.txt
pip install uvicorn

cd web
npm install
cd ..

ANTHROPIC_API_KEY=sk-ant-... ./start.sh
```

Open `http://localhost:5173`.

Manual startup:

```bash
# Terminal 1
ANTHROPIC_API_KEY=sk-ant-... uvicorn api.main:app --port 8000

# Terminal 2
cd web
npm run dev
```

Interactive API docs are available at `http://localhost:8000/docs`.

## Architecture

```text
web/                         React 18 + Vite application
api/main.py                  FastAPI app, CORS, persistence, chat, static hosting
api/intelligence.py          VaneIntelligence, Anthropic tool-use orchestration
api/engine_bridge.py         Venue loading, graph cache, parameter resolution
api/models.py                Pydantic request/response contracts
api/persistence.py           Supabase-backed runs, conversations, scenario library
simulation/network.py        Queueing network solver, Erlang-C, Allen-Cunneen
simulation/temporal.py       Arrival profiles, event lifecycle, egress curves
simulation/metrics.py        HES, SRS, Fruin LOS, revenue impact, recommendations
data/venues/                 17 sourced Las Vegas venue profiles
data/sources/                Weather, traffic, transit, events, service-rate sources
tests/                       Backend, metrics, temporal, persistence, and API tests
docs/                        Architecture, validation, deployment, data sources
```

## Core Math

Vane compiles each venue into a directed queueing network. Nodes represent gates, security lanes, concourses, concessions, restrooms, seating, exit corridors, and exits. Routing probabilities move attendee flow through the network.

Traffic equations solve:

```text
lambda = e + R^T lambda
(I - R^T) lambda = e
```

where `e` is external arrival demand and `R` is the routing matrix.

For each service node, utilization is:

```text
rho = lambda / (s * mu)
```

where `s` is server count and `mu` is service rate. M/M/s waiting probability uses Erlang-C in log-space to avoid factorial overflow for large `s`. General service and arrivals are adjusted with Allen-Cunneen:

```text
Wq_GGs ~= Wq_MMs * (ca^2 + cs^2) / 2
```

Monte Carlo trials perturb arrivals, weather, transit, and service rates. Temporal mode uses beta-distributed arrival profiles by event type, background in-event circulation, and exponential egress decay.

## Metrics

- `HES`: Human Experience Score, a multiplicative score from wait, density, weather, service quality, and access factors.
- `SRS`: Safety Risk Score, combining crush-density risk, exit-flow capacity, and estimated evacuation time.
- `Fruin LOS`: A-F pedestrian level-of-service grades from density and walking-speed bands.
- `RevenueImpact`: concession, merchandise, current-event loss, and future-demand downside models.
- `Demand`: optional ticket-price feasibility adjusts effective attendance when the price cannot support requested turnout.

Every number should be treated as decision support. Venue infrastructure values are confidence-tagged and many gate/security counts are estimates from public data.

## REST API

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/chat` | Natural language to simulation-backed response |
| `POST` | `/simulate` | Monte Carlo queueing-network simulation |
| `POST` | `/simulate/temporal` | Time-resolved event lifecycle |
| `POST` | `/scenario/compare` | Compare two scenario configurations |
| `POST` | `/scenario/what-if` | Apply perturbation and compare against baseline |
| `POST` | `/stress-test` | Run predefined stress scenarios |
| `GET` | `/runs/{run_id}` | Fetch a persisted shareable run |
| `GET` | `/scenarios` | Curated scenario library |
| `GET` | `/venues` | Venue catalog |
| `GET` | `/venues/{venue_id}` | Venue detail and graph topology |
| `GET` | `/specs` | Engine specification |
| `GET` | `/data/sources` | Data-source registry |
| `GET` | `/health` | Health, persistence, intelligence, `venues_loaded` (0 until engine ready) |
| `GET` | `/ready` | Lightweight probe for Railway — no `EngineBridge`; returns 200 immediately |

## Deployment

Vane is configured for:

- Vercel for the React app.
- Railway for the FastAPI service.
- Supabase for persisted runs, conversations, and scenario presets.
- Sentry for optional backend/frontend error tracking.

Primary deploy names use `vane-industries` and `vaneindustries` placeholders. On Vercel, keep `VITE_API_URL=/api` (or clear the dashboard override) and let `web/vercel.json` proxy `/api/*` to Railway. Vercel builds bake **`VITE_BUILD_ON_VERCEL`** so the app uses **`/api` on every hostname** (custom domains too), not only `*.vercel.app`. Configure `ANTHROPIC_API_KEY` and `SUPABASE_*` in Railway. Add `CORS_ALLOWED_ORIGINS=https://vane-industries.vercel.app` only if the browser calls Railway directly.

**Backend boot:** `EngineBridge` initializes in the background after the process binds so Railway’s **`/ready`** probe can succeed quickly; simulation and venue routes return **503** until the engine is ready. Deploy logs: `EngineBridge initialization starting...` → `EngineBridge ready with N venues`.

**Railway 502 / “Application failed to respond”:** almost always **target port ≠ `PORT`** (uvicorn listens on `$PORT`). Align the public domain target port with the **`PORT`** variable, or remove the manual target port. Details in `docs/DEPLOY.md`.

**Vercel → Railway:** set **`RAILWAY_API_ORIGIN`** on the Vercel project (no trailing slash). **`npm run build`** runs `prebuild`, which writes **`web/vercel.json`** `/api` rewrite to that origin. Use `npm run build`, not bare `vite build`, on Vercel.

See `docs/DEPLOY.md` for the full deployment checklist.

**Quick triage:** (1) Railway public URL `/ready` = 200? If not, align **Networking target port** with **`PORT`** and deploy logs’ uvicorn port (e.g. don’t leave target **3000** when the app listens on **8080**). (2) Vercel **`RAILWAY_API_ORIGIN`** + **`npm run build`**. (3) Then Supabase keys if persistence is wrong.

## Verification

```bash
python -m pytest tests/test_api.py tests/test_intelligence.py tests/test_temporal.py

cd web
npm run build
```

Run the historical back-test with:

```bash
python -m tests.validation.backtest
```

## Current Limits

Vane is theory-grounded and back-tested against public reporting, but it is not yet calibrated from direct venue scanner or queue measurements. The model can over-predict waits when public gate/security topology underestimates real throughput. Outputs are operational decision support, not regulatory certification or emergency-egress approval.

## Company

Vane Industries builds decision intelligence software for live-event and venue operations.
