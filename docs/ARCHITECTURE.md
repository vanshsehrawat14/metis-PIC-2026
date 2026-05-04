# Vane — System Architecture

Concise technical reference for engineers reading the codebase for the first
time. For runtime / deploy details see [`DEPLOY.md`](./DEPLOY.md); for data
provenance see [`data_sources.md`](./data_sources.md). **How we value every
data point, formula, and explanation**—the product’s core contract—is defined
in [`TRUST_FRAMEWORK.md`](./TRUST_FRAMEWORK.md). New features should extend
that contract, not bypass it.

---

## 1. High-level topology

```
┌─────────────────────────┐     ┌────────────────────────────┐
│  Vercel (primary SPA)   │     │  Railway (Docker)          │
│  React 18 + Vite        │ ──▶ │  FastAPI (uvicorn)         │
│  MONOLITH design        │ /api│  ├─ api/main.py            │
│  Optional: Cloudflare   │     │  ├─ api/intelligence.py    │
│  Pages (see DEPLOY.md)  │     │  ├─ api/engine_bridge.py   │
└───────────┬─────────────┘     │  ├─ api/persistence.py     │
            │                   │  └─ simulation/*           │
            │ localStorage      └─────────┬──────────────────┘
            │ (conversation_id)           │
            ▼                             │
      Share URL /runs/:id                 ├──▶ Supabase Postgres
                                          │     (runs, conversations,
                                          │      scenario_library, exports)
                                          ├──▶ Anthropic Claude Sonnet
                                          │     (tool-use LLM)
                                          ├──▶ Open-Meteo  (weather)
                                          ├──▶ Nager.Date  (US holidays)
                                          ├──▶ Ticketmaster Discovery
                                          │     (live event calendar)
                                          └──▶ Sentry (optional)
```

**Process boot (Railway):** `api.main` does **not** import `api.engine_bridge` at
module load (SciPy and the simulation stack load only when the background worker
or a lazy `VaneIntelligence()` path needs them). A FastAPI **lifespan** context
schedules `EngineBridge()` on a **thread-pool executor** so uvicorn binds and
serves **`GET /ready`** quickly (`healthcheckPath` in `railway.toml`). Routes
that need the engine call **`_ensure_bridge()`** and return **503** until
construction finishes. `/chat` uses the shared `EngineBridge` from `main`.

Single-process FastAPI. No message queue, no Redis, no worker pool. Every
request is CPU-bound Monte Carlo that finishes inside the HTTP timeout. On
this machine the current benchmark range is roughly 0.4-1.0s for FAST temporal
mode, 4.6-11.0s for DEEP temporal mode, and about 1.3-2.8s for 1,000-trial
snapshot simulations on the benchmarked local cases.

---

## 2. Request lifecycle

### 2a. `POST /simulate` (and its variants)

```
Client → FastAPI router → api.models.SimulationRequest
  → api.engine_bridge.EngineBridge.run_simulation()
    → resolve venue profile + graph from data/venues/
    → fetch live context (weather, holidays, events, traffic)
    → simulation.network.QueueingNetworkSolver
        (Erlang-C log-space, Allen-Cunneen, Whitt QNA variance)
    → simulation.metrics.compute_full_metrics
        (Fruin LOS, HES, SRS, revenue, recommendations)
  → SimulationResponse(...)
  → if req.save == true: api.persistence.save_run(...)
  → return run_id back to client, which sets /runs/:id in the URL
```

### 2b. `POST /chat`

```
Client → FastAPI → _ensure_bridge() (503 if engine still booting)
  → api.intelligence.VaneIntelligence.chat()
  → Anthropic messages.create(tools=[
        run_simulation, run_temporal_simulation, run_what_if,
        run_stress_tests, get_venue_info, get_engine_specs,
        web_search
     ])
  → tool_use loop — Claude chooses tools, FastAPI executes them against
    the shared EngineBridge, results trimmed to top-5 bottleneck nodes, sent back
  → final assistant text
  → persist conversation via api.persistence.save_conversation(id, msgs)
```

An in-memory `VaneIntelligence` instance acts as a write-through cache so
latency doesn't pay for Supabase on every turn. New sessions use the same
`EngineBridge` instance as the REST API (`VaneIntelligence(bridge=...)` from
`api.main`).

### 2c. `GET /runs/:id`

Fetch from Supabase `runs` table. Frontend hydrates the main UI from the saved
request/response pair so a viewer can inspect the original state, edit inputs,
and re-run from that baseline.

---

## 3. Simulation engine detail

The core math lives under `simulation/`:

| File | Responsibility |
|---|---|
| `network.py` | `QueueingNetworkSolver` — venue-specific G/G/s graph per venue, currently ranging from 17 to 71 nodes. Erlang-C in log-space (log-sum-exp over iterative `log(a^k/k!)`). Allen-Cunneen correction `(c_a² + c_s²)/2`. Whitt QNA fixed-point iteration to propagate variance across routing matrix. |
| `temporal.py` | `TemporalSimulator` — Beta-distribution arrival profiles per event type (NFL, concert, convention, …). Exponential egress with early-leaver trickle. FAST vs DEEP mode. |
| `metrics.py` | `compute_full_metrics` — Fruin HCM6 LOS A–F, Safety Risk (crush sigmoid + flow capacity + evacuation time), Revenue Impact (concession/merch/future-ticket with NAC benchmarks), Enhanced HES (multiplicative Human Experience Score). Generates prioritized recommendations. |
| `engine.py` | Legacy single-node Kingman — kept for unit-testing the math primitives. Not on the hot path. |

Service rates come from two tiers, each with explicit provenance:

- **Literature** — DHS / HCM6 / Fruin published values (conservative,
  citable).
- **Operational** — planning defaults informed by public event reporting,
  venue operations context, and literature upper bounds.

The tier is a request parameter and is echoed back in `data_provenance`
so every number in the UI carries its own lineage.

---

## 4. Persistence schema (Supabase)

Three tables, one storage bucket. Migration file:
[`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql).

| Table | Purpose |
|---|---|
| `runs` | Every saved simulation — full request + response JSON, indexed headline metrics (`hes`, `srs`, `wait_mean`) for list views. Powers `/runs/:id`. |
| `conversations` | Persistent LLM chat history, keyed by `conversation_id`. Frontend bootstraps this ID from `localStorage`. |
| `scenario_library` | Curated canonical scenarios (Super Bowl LVIII, UFC 306, CES, F1, Raiders). Powers the landing-page scenario strip and `/scenarios`. |
| `exports` (storage) | Reserved for PDF / CSV exports. Not yet wired. |

RLS is intentionally disabled — anonymous read/write is fine without auth.
The server holds the `service_role` key; the browser never sees it. When
auth is added, RLS can be re-enabled with minimal schema change.

Everything on the backend is **optional** — `api/persistence.py` no-ops
gracefully when `SUPABASE_URL` / `SUPABASE_SERVICE_KEY` are unset, so local
dev is zero-config.

---

## 5. Live data sources

All implemented under `data/sources/`, each exposing a uniform
`source_status()` dict (`{source, kind, url, last_fetched, ...}`) so the
`/data/sources` endpoint can surface freshness in the UI.

| Module | What it fetches | Failure mode |
|---|---|---|
| `weather.py` | Open-Meteo ERA5 (history) + forecast (≤16 days). | Same-day climatology fallback from archived Open-Meteo history for far-future dates; NOAA normals are calibration-only fallback data. |
| `holidays_live.py` | Nager.Date public holidays. | Cached last-good → static US federal fallback (built-in). |
| `events_live.py` | Ticketmaster Discovery concurrent Las Vegas events. | Returns `available=false` when the key is absent; major-event labeling is a venue-keyword heuristic, not attendance truth. |
| `traffic.py` | NDOT AADT + RTC transit baselines. | Static registry fallback with confidence flags. |
| `traffic_live.py` | Google Routes v2 route-duration proxy (`duration` vs `staticDuration`) from two LV anchor origins. Cached 10 min. | Returns `available=false` + precise `reason` when `GOOGLE_ROUTES_API_KEY` is absent; static AADT layer still drives the overlay. |
| `service_rates.py` | Literature + operational service rates. | N/A — bundled with repo. |

Key external overlays and modeled demand/revenue inputs carry `provenance`
blocks. Defaults and heuristics are surfaced rather than hidden.

---

## 6. Frontend

React 18 + Vite. Single-page app, two routes, zero framework bloat:

| Route | Component |
|---|---|
| `/` | Setup + run UI. Fetches `/scenarios` on mount and renders `ScenarioLibraryStrip`. |
| `/runs/:id` | Hydrates a saved run via `GET /runs/:id` and reconstructs the main UI state from the persisted request/response pair. |

Design system: **MONOLITH**.

- `#07080E` near-black blue-shifted canvas, 1px borders, no radii.
- JetBrains Mono for data, Instrument Serif for the wordmark.
- 6px colored status dots, 2px pulse on processing, 200ms opacity fades.
- No skeuomorphism, no gradients as decoration. Data is the hero.

Key custom hooks:

| Hook | Purpose |
|---|---|
| `useSimulation` | Form state, live-data fetch, `POST /simulate` with `save:true`, stashes `run_id`, exposes `loadRun(id)` for route hydration. |
| `useChat` | `POST /chat`, bootstraps `conversation_id` from `localStorage`, maintains it across refreshes. |
| `useVaneAPI` | Thin wrappers for `getRun`, `listScenarios`, `getScenario`, `getVenues`, etc. |

Sentry (`@sentry/react`) is DSN-gated via `VITE_SENTRY_DSN` so local dev
is silent.

---

## 7. Testing

```
tests/
├── test_api.py                FastAPI endpoints and provenance plumbing
├── test_demand.py             Ticket-price turnout feasibility
├── test_intelligence.py       LLM tool-use loop and error paths
├── test_metrics.py            Fruin LOS, revenue, recommendations
├── test_network.py            Erlang-C + QNA variance math
├── test_persistence.py        Saved-run hydration and route recovery
├── test_provenance.py         Live-vs-cached provenance guarantees
└── test_temporal.py           Beta arrivals, egress, HES/SRS
```

Run the full suite:

```bash
pytest tests/ -q
# -> see current total in local test run output
```

The intelligence tests expect `ANTHROPIC_API_KEY` to be **unset** — they
verify the 503 path. If you run them in a shell that's already got a key
loaded, one test will flip to 200. Unset it first:

```bash
# Windows PowerShell
Remove-Item Env:ANTHROPIC_API_KEY -ErrorAction SilentlyContinue
# macOS/Linux
unset ANTHROPIC_API_KEY
```

---

## 8. Adding a venue / scenario / data source

1. **New venue** — append to `data/venues/vegas_venues.json` with
   `confidence`, capacity, gate counts, corridor references. Regenerate
   graph via `EngineBridge._graph_cache` (automatic on next request).
2. **New canonical scenario** — edit `supabase/seed.py`, re-run
   `python supabase/seed.py`. The `upsert` is keyed on `slug`.
3. **New live data source** — create `data/sources/<name>.py` implementing
   `fetch(...)` + `source_status()`. Register it in
   `data/sources/registry.py` with `kind ∈ {live, cached, climatology,
   dataset, literature, fallback, user_override}`.

---

## 9. Non-goals (for now)

These are explicitly out of scope for the pitch build. Each is a
one-afternoon follow-up when needed:

- User accounts / Supabase Auth / RLS
- Redis / dedicated cache layer
- Multi-instance horizontal scaling (current `EngineBridge._graph_cache`
  is in-process)
- Admin dashboard / usage analytics
- PDF / CSV export pipeline (bucket exists, wiring pending)
