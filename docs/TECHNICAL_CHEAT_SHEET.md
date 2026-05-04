# Vane Technical Cheat Sheet

Reviewed on 2026-05-03 for Vane Industries startup operations.

PDF version: `TECHNICAL_CHEAT_SHEET.pdf` at the repo root.

This is the fast study guide for today. It is written in two layers:

- Intuition: what the model is doing in plain English
- Technical: the formula or implementation rule that actually drives the output

Use this as the canonical answer sheet for math, logic, data lineage, accuracy,
and product scope.

## 0. Game-Day Redlines

Say:

- "1,000 Monte Carlo trials per scenario"
- "Core operational outputs like wait and congestion carry uncertainty bands"
- "Operational service-rate defaults are informed by public event reporting and literature"
- "The math engine is the product; the LLM is a tool-calling narrator on top"
- "This is decision support, not ground truth or regulatory sign-off"

Do not say:

- "1,000 scenarios in seconds"
- "Every recommendation has a confidence band"
- "Under two seconds" without naming the benchmark case
- "Validated against venue-owned scanner logs"
- "No legal obstacles"
- "Makes the next Astroworld impossible"
- Any named pilot, LOI, venue conversation, TAM/SAM/SOM, or startup-cost figure unless you have separate evidence in hand

## 1. The Shortest Truthful Description

Vane is a venue-operations decision engine.

It turns a venue profile, attendance assumption, event type, date/time context,
and optional overrides into:

- a snapshot queueing-network simulation
- a temporal arrival-event-egress simulation
- safety, experience, and revenue outputs
- scenario compare, what-if, and stress-test results

It is theory-grounded, not ground truth.

## 1.1 Tech Stack And Why

- Frontend: React 18 + Vite SPA on **Vercel** (primary; `web/vercel.json` proxies `/api` to Railway); optional Cloudflare Pages per `docs/DEPLOY.md`
- Backend: FastAPI on Railway for one-process deployment and explicit typed API contracts (`EngineBridge` loads in the background after bind; `/ready` is the cheap probe)
- Simulation engine: Python queueing network + Monte Carlo + temporal lifecycle model because the math is the core product
- LLM layer: Claude as a tool-calling narrator only; it does not invent the math or overwrite engine outputs
- Persistence: Supabase for saved runs, conversations, and scenario library

If an operator or technical reviewer asks "why this stack?":

- React/Vite on Vercel with an `/api` rewrite keeps the browser same-origin to the API and avoids CORS for the default setup
- FastAPI keeps the backend explicit and auditable
- Python is the right place for queueing, Monte Carlo, and scientific logic
- Supabase is enough persistence for share links and chat memory without building auth infrastructure first

## 2. What Goes Into A Run

### Intuition

Every result is conditioned on five things:

1. Which venue this is
2. How many people are coming
3. What kind of event it is
4. What date and time it happens
5. Whether the user overrides weather, transit, service-rate, or ticket-price assumptions

### Technical

- Venue topology comes from `data/venues/vegas_venues.json`
- Weather, holiday, event, and traffic context are resolved in
  `api/engine_bridge.py`
- Service-rate tier is `operational` or `literature`
- If `avg_ticket_price` is supplied, Vane first resolves a price-feasible
  turnout ceiling before running queueing and revenue math
- The backend then calls:
  - `simulation/network.py` for the snapshot engine
  - `simulation/temporal.py` for lifecycle behavior
  - `simulation/metrics.py` for HES, SRS, revenue, and recommendations

## 3. The Pipeline

### Intuition

Vane does not jump straight from text to an answer.

It follows this chain:

1. Build a venue-specific queueing network
2. Solve the traffic equations to get arrivals at each node
3. Compute per-node wait, queue length, utilization, and bottlenecks
4. Repeat under Monte Carlo noise to get distributions
5. Run a lifecycle pass to see when congestion happens
6. Convert those physical outputs into HES, SRS, revenue, and recommendations

### Technical

- Queue network solve:
  `lambda = (I - R^T)^(-1) gamma`
- Node formulas:
  - offered load: `a_i = lambda_i / mu_i`
  - utilization: `rho_i = a_i / s_i = lambda_i / (s_i * mu_i)`
- Metrics are then derived from the solved node state and, when available,
  the temporal peak state

## 4. Core Math

### 4.1 Snapshot Queueing Network

Intuition:

Each gate, security bank, concession bank, restroom bank, corridor, and exit
is treated as a service or flow node. The network asks: if this many people are
trying to move through this structure during the peak hour, where does the line
form and how bad does it get?

Technical:

- Routing solve:
  `lambda = (I - R^T)^(-1) gamma`
- Erlang-C probability of waiting for a stable multi-server queue:
  `C(s,a) = [(a^s / s!) * 1 / (1-rho)] / [sum_{k=0}^{s-1} a^k/k! + (a^s / s!) * 1 / (1-rho)]`
  where `rho = a / s`
- Base M/M/s queue wait:
  `Wq = C(s,a) / (s * mu * (1-rho))`
- General-service correction:
  `Wq_corrected = Wq * ((c_a^2 + c_s^2) / 2)`
- Queue length by Little's law:
  `Lq = lambda * Wq_corrected`

Where in code:

- `simulation/network.py`

Why it matters:

- This is the mathematical heart of the product
- If operators ask "what makes the wait estimate non-hand-wavy?" this is the
  answer

### 4.2 Variability Propagation

Intuition:

Queues downstream are not independent. If upstream arrivals get bursty, the
next stage inherits some of that burstiness.

Technical:

- The engine uses a Whitt-QNA style fixed-point pass to propagate
  inter-arrival variance through the routing graph
- Output variance is not guessed from scratch at each node; it is updated from
  the upstream departure process and routing fractions

Where in code:

- `simulation/network.py`

Why it matters:

- It is the reason Vane is stronger than a single isolated queue calculator

### 4.3 Throughput And Bottlenecks

Intuition:

The venue does not move people at the sum of ticketing plus security capacity.
The same people pass through both stages. The true system throughput is bounded
by the slowest stage in the chain.

Technical:

- Node throughput is `min(lambda_i, s_i * mu_i)` for stable nodes
- Venue throughput is the minimum effective stage throughput across the ingress
  chain
- Bottleneck frequency is the share of Monte Carlo trials in which a node is
  the tightest constraint

Why it matters:

- This is what makes recommendations like "add lanes here, not there" credible

### 4.4 Corridor Density And Fruin LOS

Intuition:

Once density rises, walking speed and comfort collapse quickly. Fruin gives a
 standard way to translate density into crowding grades.

Technical:

- Corridor density:
  `density = Lq / area`
- This is currently a queue-density proxy, not a full spatial occupancy model
- Fruin thresholds:
  - A: `< 0.31 p/m^2`
  - B: `0.31-0.43`
  - C: `0.43-0.72`
  - D: `0.72-1.08`
  - E: `1.08-2.17`
  - F: `>= 2.17`
- Walking speed model:
  `v(d) = 1.2 * max(0.1, 1 - 0.35d)` for `d < 2.17`

Why it matters:

- Fruin is one of the clearest operator-facing ways to connect math to intuitive
  crowd comfort and risk

### 4.5 Monte Carlo Layer

Intuition:

Vane does not trust one deterministic run. It perturbs arrivals and service
rates, then reports the distribution.

Technical:

- Snapshot default: `1,000` trials per scenario
- Arrival perturbation by trial:
  `gate_rate *= (1 + weather_factor * noise * 0.3)`
- Transit perturbation by trial:
  `gate_rate *= (1 - transit_factor * 0.15 + noise * 0.1)`
- Service rates are also perturbed per node, with weather-driven degradation
  strongest on security and concessions
- Output uncertainty is surfaced mainly as mean, P10, and P90 on core
  operational metrics

Why it matters:

- This is the right answer when operators ask what "probabilistic" means here

### 4.6 Temporal Lifecycle Model

Intuition:

The snapshot engine asks "what does the peak arrival hour look like?"
The temporal engine asks "when does the pain happen, how long does it last,
and what happens at egress?"

Technical:

- Arrival curve:
  `lambda(t) = N * Beta(x; alpha, beta) / T`
  where `x` is the fraction of the arrival window that has elapsed
- Early departures:
  uniform trickle during the final `20` minutes
- Main egress:
  `lambda_exit(t) = N_remaining * kappa * exp(-kappa * t)`
- Background circulation during the event:
  `0.08 * peak_arrival_rate`
- Waiting burden:
  `total_person_hours_waiting = integral Lq(t) dt / 60`

Modes:

- `fast`: deterministic lifecycle pass
- `deep`: fast pass plus Monte Carlo sweeps at arrival-phase critical checkpoints, where the snapshot approximation is strongest

Why it matters:

- This is how Vane can answer "when should I staff up?" instead of only "how
  bad could it get?"

### 4.7 Safety Risk Score (SRS)

Intuition:

SRS is a planning score, not a government standard. It answers: what is the
dominant safety constraint in this scenario right now?

Technical:

- Crush-risk component:
  `SRS_crush = 1 / (1 + exp(-(d_max - 1.5) * 4))`
- Flow-capacity component:
  `SRS_flow = max(0, 1 - exit_throughput / required_throughput)`
  with `required_throughput = attendance * 60 / 30`
- Evacuation-time component:
  `evac_minutes = attendance / (exit_throughput / 60)`
  `SRS_evac = clamp((evac_minutes - 30) / 60, 0, 1)`
- Reported structural score:
  `SRS = max(SRS_crush, SRS_flow, SRS_evac)`
- If temporal peak safety is worse than the structural snapshot, the reported
  safety layer takes that worse temporal peak

How to explain it:

- `8` minutes is a code-style reference point
- `30` minutes is the current planning target used for risk ramping
- The score is internal and transparent, not an external certification metric

### 4.8 Human Experience Score (HES)

Intuition:

HES is meant to capture compounded pain. One bad factor hurts, but multiple bad
factors compound.

Technical:

- Weighted multiplicative form:
  `HES = 100 * product(w_i * f_i + (1 - w_i))`
- Default weights:
  - wait: `0.35`
  - density: `0.25`
  - temperature: `0.20`
  - service: `0.10`
  - access: `0.10`

Factor formulas:

- Wait:
  `f_wait = exp(-0.05 * max(0, wait_minutes - 5))`
- Density:
  mapped from worst Fruin grade
- Temperature:
  comfort band is `60F-80F`, then penalty outside that range
- Service:
  `f_service = max(0.2, 1 - 0.06 * max(0, concession_wait - 3))`
- Access:
  average of entry and exit convenience terms

How to explain it:

- HES is not a generic sentiment score
- It is a transparent operational composite built from queueing outputs and
  environment assumptions

### 4.9 Revenue Layer

Intuition:

Revenue is modeled downside-at-risk, not audited event P&L.
If ticket price is supplied, Vane first computes an effective attendance
`N_eff` so revenue is not calculated off an impossible sell-through assumption.

Technical:

- Price-feasible turnout:
  `fill_price = clamp(fill_ref * (P / P_ref)^(-epsilon), fill_floor, 1.0)`
- Effective attendance:
  `N_eff = min(N_req, capacity, capacity * fill_price)`

- Spend-tier multiplier:
  `tau = clamp((P / 95)^0.42, 0.65, 1.45)`
  where `P` is average ticket price in USD

- Concession baseline:
  `base = N_eff * purchase_probability * concession_per_capita * tau`
- Concession penalty:
  `wait_penalty = max(0.2, 1 - 0.08 * concession_wait_minutes)`
- Concession actual:
  `actual = base * wait_penalty`

- Merchandise baseline:
  `base = N_eff * merch_purchase_probability * merchandise_per_capita * tau`
- Merchandise penalty:
  `density_penalty = max(0.3, 1 - 0.5 * max(0, density - 0.43))`

- Future ticket effect:
  `repeat_probability = base_prob * (HES / 70)^1.5`, capped at `1.0`

How to explain it:

- Current-event revenue is benchmark-driven
- Ticket price now matters twice: once through turnout feasibility, and again
  through spend tier / future-ticket value
- Future-demand lift is modeled separately
- This layer is useful for prioritization, but it is the least empirical part
  of the stack unless client POS/CRM data is added

## 5. Data Lineage

### Strongest Inputs

- Weather history and forecast: Open-Meteo / ERA5
- Venue capacities: curated public venue specs
- Service-rate literature: DHS, Fruin, HCM6, IAAM-style operational
  benchmarks

### Medium Inputs

- NDOT AADT corridor baselines
- RTC transit context
- Operational service-rate defaults informed by public-event reporting and literature upper bounds

### Weakest Inputs

- Exact gate geometry for venues without public plans
- Security lane counts for some venues
- Convention registration topology
- Revenue benchmarks without client transaction data

### Source Categories In The Product

Vane deliberately separates:

- live data
- cached data
- literature and standards
- static datasets
- heuristics and benchmark assumptions
- user overrides

That separation is not cosmetic. It is how the system stays honest.

### Why These Sources

- Open-Meteo: public forecast + historical weather with no proprietary contract required
- NDOT and RTC: official local traffic and transit baselines for Las Vegas access context
- Venue operator specs and public venue documents: best public source for capacities and infrastructure assumptions
- DHS, Fruin, HCM6, and IAAM-style references: citable queueing and crowd-management benchmarks when venue-owned throughput logs do not exist
- Ticketmaster and Nager.Date: lightweight public overlays for concurrent events and holidays

## 6. Accuracy And Limits

### What We Can Defend

- Better fit for stadium and arena ingress than for convention registration
- Explicit uncertainty on core operational outputs
- Clear provenance on venue, weather, traffic, service-rate, and demand inputs
- Useful operational ranking of bottlenecks and deltas

### What We Cannot Defend

- "Ground truth" accuracy
- Universal sub-2-second runtime
- Regulatory sign-off
- Venue-specific measured queue accuracy without client data

### Best Accuracy Summary

"Vane is theory-grounded, back-tested against public event reporting, and most
useful as a decision-support engine. It is strongest where venue topology and
ingress structure are well approximated, and weaker where registration flow,
dynamic rerouting, or missing geometry dominate the outcome."

## 7. How To Use The Product In A Demo

1. Select the venue
2. Set event type and attendance
3. Use auto mode if date/time matters, or manual overrides if you want a
   controlled scenario
4. Run the snapshot first
5. Use temporal mode to answer "when"
6. Use compare and what-if to show operational leverage
7. Use stress tests to show resilience
8. Use the math panel when an operator asks where a number came from

## 8. Best Answers To Likely Judge Questions

### What makes this different from a normal spreadsheet?

It solves a venue-specific queueing network, not a flat ratio model, then runs
Monte Carlo and lifecycle analysis on top of that structure.

### Is this AI or math?

The math is the engine. The LLM is only a tool-calling narrator on top of the
engine.

### What is the most important number?

Usually the controlling metric is mean wait plus its uncertainty band, because
that is where staffing, throughput, experience, and revenue all meet.

### What is your weakest area?

Convention registration flow and any venue whose gate geometry is only inferred
from public sources.

### If you had one free improvement after the competition, what would it be?

Add a dedicated registration-node model for conventions and expand the public
back-test set. That would improve both accuracy and credibility without buying
proprietary data.

## 9. Free Next Improvements

These are the highest-value improvements that do not require buying data:

- Add a convention-registration node class instead of reusing arena gate logic
- Expand the public-event back-test set beyond the current three flagship cases
- Tighten venue geometry using more public maps and seating/entry guides
- Standardize every public-facing runtime claim against measured benchmark docs
- Keep surfacing provenance in the UI whenever a heuristic is being used
