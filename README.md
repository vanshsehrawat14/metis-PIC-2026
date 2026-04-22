# METIS INDUSTRIES — Decision Intelligence Engine

> **Describe a scenario in plain English. Metis runs 1,000 Monte Carlo trials, resolves venue context, and returns a defensible operational answer.**

Built for the **UNLV President's Innovation Challenge 2026** by **Metis Industries**.

---

## What It Is

METIS replaces static operational planning with probabilistic, stress-tested simulation for high-density venue events. You describe a scenario — *"Sold-out UFC fight at T-Mobile Arena, 110°F forecast, one transit line down"* — and Metis translates it into a 1,000-trial Monte Carlo simulation, returning wait times, safety risk scores, revenue impact, and prioritized operational recommendations.

The intelligence layer uses Claude Sonnet to interpret natural language, call the simulation engine as tools, and synthesize results into plain-English guidance.

---

## Quick Start

```bash
# 1. Install Python dependencies
pip install -r requirements.txt
pip install uvicorn

# 2. Install frontend dependencies
cd web && npm install && cd ..

# 3. Start both services (requires Anthropic API key)
ANTHROPIC_API_KEY=sk-ant-... ./start.sh
```

Open **http://localhost:5173** — the MONOLITH interface.

Or start services manually:

```bash
# Terminal 1 — FastAPI backend
ANTHROPIC_API_KEY=sk-ant-... uvicorn api.main:app --port 8000

# Terminal 2 — Vite dev server
cd web && npm run dev
```

---

## Mobile Demo Readiness

The landing screen is now mobile-first for QR-code demo traffic:

- On desktop, the setup screen keeps the split hero + controls composition.
- On tablet and phone widths, the setup form is prioritized ahead of the hero copy.
- Venue selection no longer depends on a trapped inner pane; the landing page can scroll naturally on mobile.
- The primary `Run simulation` CTA stays reachable near the bottom of the viewport with safe-area-aware spacing.

Before any live presentation, verify the home screen once on a real phone or emulator at roughly `390x844` or `430x932` so the venue picker, event type buttons, and run CTA are all reachable without horizontal scrolling.

---

## Architecture

```
web/                          React 18 + Vite — MONOLITH UI (chat + simulation panel)
api/
  main.py                     FastAPI — 11 REST endpoints + /chat + /chat/{id}
  intelligence.py             MetisIntelligence — Claude Sonnet tool-use loop
  engine_bridge.py            EngineBridge — parameter resolution, venue loading, graph cache
  models.py                   Pydantic request/response schemas
simulation/
  network.py                  QueueingNetworkSolver — venue-specific queueing network (17-71 nodes), Erlang-C + Allen-Cunneen + Whitt QNA
  temporal.py                 TemporalSimulator — Beta-distribution arrivals, egress, HES/SRS
  metrics.py                  compute_full_metrics() — Fruin LOS, revenue, safety, recommendations
  engine.py                   MonteCarloEngine — legacy single-node Kingman (kept for reference)
data/
  venues/vegas_venues.json    17 Las Vegas venue profiles with confidence-tagged capacities and infrastructure
  sources/weather.py          Open-Meteo ERA5 + forecast; heat index; weather_severity
  sources/traffic.py          NDOT AADT + RTC transit; get_traffic_context()
  sources/service_rates.py    DHS/Fruin/HCM6 service rates + Kingman helper
  calibration/                Theory-grounded calibration pipeline (V2)
tests/                        178 tests across all layers (network, temporal, metrics, API, LLM)
```

---

## The Simulation Engine

**Queueing network** — Every venue is compiled into its own queueing network, with graph size ranging from 17 to 71 nodes in the current catalog. Security gates, corridors, seating zones, concessions, restrooms, and exits are modeled as G/G/s service stations or flow links.

**Erlang-C in log-space** — s=100+ servers cause factorial overflow. Log-sum-exp with iterative log(a^k/k!) avoids this. Allen-Cunneen correction adjusts for general service via (c_a² + c_s²)/2 factor.

**Monte Carlo** — 1,000 correlated trials per evaluation. Weather degrades service rates *and* inflates arrival variance simultaneously. Departure variance propagates through the routing matrix via Jackson network departure theorem.

**Temporal simulation** — Beta-distribution arrival profiles for 9 event types (NFL, concert, convention, etc.). Exponential egress with early-leaver trickle. FAST mode is interactive; DEEP mode adds stochastic checkpoint bands and takes several seconds on larger venues. On this machine, FAST benchmarks ranged from ~0.5s (Thomas & Mack) to ~1.6s (Allegiant), while DEEP ranged from ~7s to ~14s.

**Metrics** — FruinLOS (HCM6 pedestrian density A-F), RevenueImpact (concession/merch/future-ticket with NAC benchmarks), SafetyRiskScore (crush sigmoid + flow capacity + evacuation time), EnhancedHES (multiplicative Human Experience Score). Uncertainty bands are explicit on the core operational outputs (for example wait and congestion P10/P90), not every derived metric.

---

## The Intelligence Layer

```
User message → POST /chat → MetisIntelligence.chat()
  → Claude Sonnet (6 tools + web_search)
    → run_simulation         Monte Carlo network snapshot
    → run_temporal_simulation Time-resolved event lifecycle
    → run_what_if            Scenario delta analysis
    → run_stress_tests       Gate failure / extreme heat / transit shutdown / staffing cut / mass egress / compound
    → get_venue_info         Venue profiles + graph topology
    → get_engine_specs       Technical specification
  → Tool results → trimmed to top-5 bottleneck nodes → back to Claude
  → Final natural-language response with operational recommendations
```

Claude translates real-world factors (concurrent events, road closures, demographics, security levels) into simulation parameters using a factor translation guide in the system prompt.

---

## REST API

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/chat` | Natural language → simulation → natural language |
| POST | `/simulate` | Monte Carlo network simulation (set `save: true` for a shareable `run_id`) |
| POST | `/simulate/temporal` | Time-resolved event lifecycle |
| POST | `/scenario/compare` | Compare two scenario configurations |
| POST | `/scenario/what-if` | Apply perturbation, compare to baseline |
| POST | `/stress-test` | 6 predefined stress scenarios + resilience score |
| GET | `/runs/{run_id}` | Fetch a persisted run (shareable URL backend) |
| GET | `/scenarios` | Curated canonical scenario library |
| GET | `/scenarios/{slug}` | Single scenario preset |
| GET | `/venues` | All 17 Las Vegas venue profiles |
| GET | `/venues/{venue_id}` | Venue detail + graph topology |
| GET | `/specs` | Engine technical specification |
| GET | `/data/sources` | Full data-source registry with freshness + provenance |
| GET | `/health` | System health check (intelligence, persistence, data-source summary) |

Interactive docs at **http://localhost:8000/docs**.

---

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — topology, request
  lifecycles, simulation math, persistence schema, frontend structure.
- [`docs/BENCHMARKS_AND_VALIDATION.md`](docs/BENCHMARKS_AND_VALIDATION.md) — measured runtimes, historical back-test results, and model limitations.
- [`docs/DEPLOY.md`](docs/DEPLOY.md) — end-to-end hosting walkthrough
  (Cloudflare Pages + Railway + Supabase + Sentry), ~1 hour to live URL.
- [`docs/data_sources.md`](docs/data_sources.md) — every external data
  source with license, coverage, and which module consumes it.
- [`docs/competitive.md`](docs/competitive.md) — positioning vs. existing
  crowd-simulation tools.
- [`docs/PITCH_DECK_FACT_CHECK.md`](docs/PITCH_DECK_FACT_CHECK.md) — redlines for claims that need softer wording or explicit evidence.
- [`docs/TECHNICAL_CHEAT_SHEET.md`](docs/TECHNICAL_CHEAT_SHEET.md) — formulas, data lineage, metric logic, and judge-facing technical notes.
- [`TECHNICAL_CHEAT_SHEET.pdf`](TECHNICAL_CHEAT_SHEET.pdf) — printable PDF version of the technical cheat sheet.

## Hosting & Persistence

Metis ships publicly as:

- **Cloudflare Pages** — React SPA
- **Railway** — FastAPI (Dockerfile at repo root)
- **Supabase** — Postgres for runs / chat / scenario library
- **Sentry** — error tracking (optional)

Setup is ~1 hour end-to-end. See [`docs/DEPLOY.md`](docs/DEPLOY.md) for the
full walkthrough including environment-variable wiring and the verification
checklist.

Every simulation is persisted with a `run_id` when Supabase is configured.
The SPA reflects this in the URL as `/runs/<uuid>` — copy that URL to share
a scenario with anyone; they'll see the same scenario state and can rerun
from that baseline in the main UI.

---

## Venues

17 Las Vegas venues with sourced capacities, gate counts, and infrastructure profiles:

Allegiant Stadium · T-Mobile Arena · Sphere Las Vegas · Las Vegas Convention Center · Las Vegas Festival Grounds · Thomas & Mack Center · MGM Grand Garden Arena · Mandalay Bay Events Center · Caesars Palace Colosseum · Resorts World Theatre · Las Vegas Motor Speedway · Michelob Ultra Arena · Dolby Live at Park MGM · Encore Theater · The Venetian Expo · The Theater at Virgin Hotels Las Vegas · Orleans Arena

All venue data includes `confidence` fields (`high` / `medium` / `low`) and provenance sources. Model confidence overall: **LOW-MEDIUM** — theory-grounded, no empirical validation from real LV events.

---

## Design System — MONOLITH

The frontend follows a precision-instrument aesthetic:

| Element | Specification |
|---------|--------------|
| Background | `#07080E` near-black blue-shifted |
| Data font | JetBrains Mono 300/400/500 — tabular-nums |
| Editorial font | Instrument Serif — wordmark only |
| Borders | 1px only, no border-radius anywhere |
| Status | 6px colored dots — no full-color backgrounds |
| Animation | Opacity fades 200ms; one staggered bar animation |
| Processing | 2px pulse bar + thinking dots in chat |

Landing behavior:

- Results mode uses the fixed app shell with internal scrolling for the command-center dashboard.
- Setup mode uses a document-style mobile shell so QR visitors can scroll directly through venue and scenario controls.

---

## Model Confidence

This system is **theory-grounded but not empirically validated**. Service rates are from DHS crowd management standards, Fruin LOS, and HCM6. Arrival profiles are calibrated to crowd management literature. No direct queue measurement data from Las Vegas venues exists in the model.

Output should be treated as decision-support intelligence, not ground truth. The system is explicit about uncertainty bands on core operational outputs, and the validation docs call out where the model is weaker.

---

*Metis Industries · UNLV President's Innovation Challenge 2026*
