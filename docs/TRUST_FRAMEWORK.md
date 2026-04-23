# Trust, provenance, and valuation — the core of Metis

This document is not marketing copy. It is the **contract** between the
engineering team, the product, and anyone judging whether to rely on
Metis: investors, venue operators, safety officers, and technical
competition panels.

**Thesis:** People use Metis because of **thoroughness, precision, and
honesty about limits**—not because we hide uncertainty behind a chat
interface. An LLM can speculate about “if I price tickets at X…”. Metis
must show **where every number comes from**, **which equations bind
it**, and **how much weight we place on each input**. If we cannot
defend a line of math or a data point, it does not ship as fact.

This applies **everywhere**: queueing, safety, experience scores,
revenue, weather overlays, and every sentence in a derivation panel.

---

## 1. Three kinds of “truth” in the stack

| Kind | What it is | How we treat it in UI and API |
|------|------------|--------------------------------|
| **Measured or fetched** | Live or cached API responses, published datasets, standards text we cite verbatim | **Highest weight** for “what the world is doing right now” when fresh. Must appear in `data/sources/registry` and/or `docs/data_sources.md` with URL, license, and freshness. |
| **Physics / OR / standards** | Erlang-C, Allen–Cunneen, Fruin LOS, NFPA references, HCM6 midpoints | **Highest weight** for “how crowds and queues behave.” Cite the identity in the derivation sheet; link literature in registry where applicable. |
| **Benchmarks and heuristics** | NAC-style spend midpoints, turnout-feasibility elasticity by ticket price, τ spend-tier from ticket price, HES exponents, revenue attach rates | **Explicitly labeled** as industry midpoints or calibrated heuristics—never as empirical truth from the user’s P&L. Exposed in `metrics.*.provenance` and in copy as “benchmark” / “heuristic.” |

**Rule:** If it is not in one of the rows above, it is a **gap**—say so
in limitations (see revenue `provenance.limitations` as the pattern).

---

## 2. How we “value” a data point (confidence ≈ weight in decisions)

Every external or internal number should be mentally tagged (and,
where possible, machine-tagged) with:

1. **Source** — primary URL, file path, or “derived from `simulation/*`.”
2. **Freshness** — live, cached (TTL), static annual, or one-time scrape.
3. **Epistemic role** — “bounds capacity,” “scales a factor,” or “drives a dollar figure.”
4. **Sensitivity** — if wrong by 20%, does safety flip? Does revenue move order-of-magnitude? Document in code comments or this doc for high-sensitivity links.

`docs/data_sources.md` already does this for *many* external feeds. New
**live** endpoints must be added to `data/sources/registry.py` so
`/data/sources` stays the single place to audit “what is real vs
dataset.”

### 2.1 Context layers — venue, event type, and time

Metis is **not** one static spreadsheet. The same attendance number means
different things at different places, for different programs, on
different days. Three layers bound every run:

| Layer | What it controls | Where it lives |
|-------|------------------|----------------|
| **Venue** (`venue_id`) | Topology: gates, security, corridors, capacities, routing | `data/venues/vegas_venues.json` → `VenueGraph` |
| **Event type** (`event_type`) | Arrival **window length** and **Beta(α,β)** ingress curve; egress decay κ; peak-hour λ for MC | `simulation/network.py` (`PEAK_ARRIVAL_WINDOW_HOURS`), `simulation/temporal.py` (`ArrivalProfile.EVENT_PROFILES`) |
| **Ticket price** (`avg_ticket_price`) | **Price-feasible turnout ceiling** before queueing and revenue math run | `simulation/demand.py` → `metrics.demand.provenance` |
| **Event type** (revenue) | **Category priors** on NAC/Technomic F&B and merch *midpoints* (theater vs NFL vs trade show) | `simulation/metrics.py` → `revenue.provenance.event_type_context` |
| **Clock / calendar** (`event_date`, `event_time`) | Weather, traffic, holiday overlays | `api/engine_bridge.py` |

If any of these were ignored, load and dollar “advice” would be
systematically wrong. The mathematician’s standard is: **state the
model, state the conditioning event, then integrate** — that is what
the stack above is for.

---

## 3. How we “value” a calculation

For every **reported metric** (wait, HES, SRS, revenue, bottleneck, LOS,
unstable %, solve time):

- **Identity** — the governing equation or composite, in notation a
  reviewer can check (derivation panels).
- **Inputs** — which come from the network engine, which from weather,
  which from benchmarks.
- **Substitution** — numbers plugged in, in one place, so a judge can
  follow the chain.
- **Limitations** — e.g. no POS data for revenue, no measured waits at
  venues (per `data_sources.md` “What We Do Not Have”).

Code lives in `simulation/metrics.py` and the queueing/temporal
modules. **New metrics** should extend the same pattern: formula in
code comment + user-visible derivation, not a magic number in the UI.

---

## 4. How we “value” an explanation (UX and LLM)

- **UI derivation sheets** — Instrument Serif for titles, clear split
  between *identity*, *inputs*, and *provenance*; no mixing sans
  display headings with serif body (see design rules in
  `web/src/styles/globals.css` comments).
- **Chat** — The intelligence layer is **narration over tools**; tool
  outputs are grounded in the engine. If the model hedges, it should
  mirror `provenance` and registry facts, not invent new coefficients.

If an explanation cannot point to a formula row or a registry entry, it
is **opinion** and must be labeled as such.

---

## 5. Implementation map (for reviewers)

| Concern | Where it lives |
|---------|----------------|
| All external + benchmark sources | `data/sources/registry.py`, `GET /data/sources`, `docs/data_sources.md` |
| Revenue honesty + limitations | `simulation/metrics.py` → `RevenueImpact`, `revenue.provenance` on responses |
| Weather / traffic / transit honesty | `api/engine_bridge.py` provenance blocks per overlay |
| User-visible derivations | `web/src/App.jsx` (Sheet / whiteboard panels) |

---

## 6. What “done” looks like (ongoing)

- **P0 (must not regress):** New live data source → registry + docs;
  new revenue-affecting parameter → `provenance` or explicit benchmark
  table; new top-level metric → derivation panel or documented exception.
- **P1 (product maturity):** Optional **client** priors (POS, historical
  attach rates) with `kind: "client_data"` in provenance, replacing
  generic benchmarks where the customer trusts their own data more than
  ours.
- **P2 (research):** Econometric or Bayesian layers where we *fit* from
  anonymized event cohorts—only when the statistics are defensible and
  the method is published in-code.

Metis wins when **every** layer—from byte to boardroom—answers: *why
should I believe this number?* with something better than “the model
said so.”
