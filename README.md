# Metis Industries — Enterprise Decision Engine

> **Set a goal. Adjust variables. Run 1,000 simulations. Get optimized recommendations. In seconds.**

Built for the **UNLV President's Innovation Challenge 2026** by **Metis Industries**.

Metis Industries replaces static operational planning with probabilistic stress-tested simulation. It is designed as a universal business decision engine — tested on high-density event scenarios, built to scale to housing policy, transit planning, and emergency response.

---

## Live Demo

```bash
pip install -r requirements.txt
streamlit run app.py
```

---

## How It Works

The system follows a six-step flow on every run:

1. **Set a goal** — minimize congestion, minimize wait time, or maximize revenue safely
2. **Adjust inputs** — venue, date/time, capacity, staff, price
3. **Run simulation** — 1,000 Monte Carlo trials through a Kingman queueing model
4. **See outcomes with uncertainty** — P10 / Expected / P90 bands for every metric
5. **Understand tradeoffs** — Revenue vs. Congestion Risk scatter across 100 configurations
6. **Get optimized recommendations** — plain-English prescriptive directives with confidence scores
7. **See the cost of doing nothing** — explicit delta between current config and best option

---

## Architecture

```
metis-industries/
├── app.py                      # Streamlit UI — the full product
│
├── simulation/
│   ├── engine.py               # MonteCarloEngine — Kingman queueing, vectorized numpy
│   └── environment.py          # Synthetic environment generator (location → weather/traffic)
│
├── optimization/
│   └── optimizer.py            # VectorizedOptimizer — 10×10 grid search, confidence scoring
│
├── visualization/
│   └── plots.py                # Plotly charts — tradeoff scatter, environmental radar
│
├── .streamlit/
│   └── config.toml             # Dark theme config
└── requirements.txt
```

---

## The Math

**Queueing model** — Kingman's G/G/1 approximation for expected wait time:

```
E[W] ≈ (ρ / (1 − ρ)) × (cₐ² + cₛ²) / 2 × τ
```

- `ρ` = utilization (demand / capacity), capped at 0.98 to model crowd balking
- Arrival variance `cₐ²` is mapped to weather and transit stress
- Service variance `cₛ²` is mapped to staff efficiency noise

**Monte Carlo** — 1,000 correlated trials per evaluation. Weather stress degrades capacity *and* inflates demand simultaneously (not independent noise). This prevents physically unrealistic scenarios.

**Price elasticity** — Non-linear curve. Demand is linear below $200, then collapses exponentially above it. Prevents the optimizer from naively pushing price to the maximum bound.

**Optimizer** — 10×10 vectorized grid search (100 configs evaluated in one numpy call). Scores are fully vectorized — no Python loop over the grid. Returns top 3 configurations with confidence levels.

**Confidence** — Each recommendation carries a probability score computed via normal CDF approximation using `math.erf`. Given mean and P90 of the distribution, sigma is estimated as `(P90 − mean) / 1.2816`. No scipy required.

**Human Experience Score (HES)** — Bounded 0–100. Wait penalty scales linearly under 15 minutes, then accelerates as `(t − 15)^1.5`. Congestion and heat apply additive penalties.

---

## Synthetic Environment

Type any location and the engine synthesizes its operational environment:

- Known cities (Miami, London, Las Vegas, Tokyo, etc.) have hand-tuned climate and density profiles
- Unknown locations fall back to an MD5 hash of the location string for consistent generation
- Time of day determines traffic stress (morning/evening rush peaks at 0.85–0.90)
- Season adjusts weather risk (summer amplified in heat cities, winter in temperate ones)
- Weekend modifier reduces commuter traffic by ~28%

This means a demo works for any real-world scenario without live API calls.

---

## Key Design Decisions

| Decision | Reason |
|---|---|
| Vectorized numpy (no loops) | Sub-2-second latency even for 100-config grid search |
| Correlated noise (not independent) | Realistic: heat degrades both supply and demand simultaneously |
| Utilization capped at 0.98 | Prevents asymptotic queueing explosion in the UI |
| `math.erf` for confidence | No scipy dependency; derivable from mean + P90 |
| Session state for computation | Demo-safe: results don't jump on every slider move |
| Stress tests always computed | Shows system resilience without extra user interaction |

---

## Bigger Vision

We start with venues because:
- Human flow is measurable
- Operational variables are controllable
- Systems are bounded

Once validated, this becomes a stress-testing engine for **housing policy, transit planning, food access, and emergency response**.

This is a path from operational intelligence to policy intelligence.

---

*Metis Industries · UNLV President's Innovation Challenge 2026*
