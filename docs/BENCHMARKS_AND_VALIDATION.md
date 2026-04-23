# Benchmarks and Validation

Reviewed on 2026-04-22 from the code in this repository.

This document is the safe performance and validation language for the pitch.
It is intentionally narrower than marketing copy. Everything below is either
measured from this repo on the local machine or taken from the public-event
back-test already bundled with the project.

## Runtime Benchmarks

These are local measurements, not cloud SLAs.

### Snapshot Monte Carlo

All snapshot runs below use 1,000 Monte Carlo trials per scenario.

- Thomas & Mack Center, concert, 17,000 attendance:
  `1320.7 ms`, `1351.7 ms`, `1354.7 ms`
  Mean: `1342.4 ms`
- T-Mobile Arena, boxing/MMA, 18,000 attendance:
  `1534.6 ms`, `1560.7 ms`, `1570.7 ms`
  Mean: `1555.3 ms`
- Allegiant Stadium, NFL, 61,000 attendance:
  `2812.4 ms`, `2792.2 ms`, `2700.3 ms`
  Mean: `2768.3 ms`

### Temporal API

These numbers use the top-level `/simulate/temporal` response time, which
includes the full backend work for the selected mode.

- Thomas & Mack Center, concert, 17,000 attendance:
  - `fast`: `446.4 ms`
  - `deep`: `4575.6 ms`
- Allegiant Stadium, NFL, 61,000 attendance:
  - `fast`: `991.1 ms`
  - `deep`: `10982.9 ms`

### What This Means

- "In seconds" is defensible for snapshot simulations and fast temporal runs.
- "Under two seconds" is only defensible for some arena-scale cases, not as a
  universal claim.
- Deep temporal mode should be described as "several seconds" or "low tens of
  seconds on larger venues," not as near-instant.

## Historical Back-Test

The repository back-test is theory-grounded and public-source-based. It is not
instrumented validation from venue scanner logs or sensor feeds.

### Public-event cases

- Super Bowl LVIII, Allegiant Stadium:
  - Predicted wait P10-P90: `23-67 min`
  - Documented wait range: `30-45 min`
  - Status: overlap on ingress wait band, but modeled egress is much longer
    than the documented range
  - Readout: strongest of the current public comparisons
- UFC 306 at Sphere Las Vegas:
  - Predicted wait P10-P90: `13-64 min`
  - Documented wait range: `15-25 min`
  - Status: overlap exists, but the band is wide and the mean is still high
  - Readout: reasonable directional match, weaker precision than Allegiant
- CES 2024 peak day, Las Vegas Convention Center:
  - Predicted wait P10-P90: `0-0 min`
  - Documented wait range: `10-20 min`
  - Status: poor match
  - Readout: convention registration and hall-to-hall flow are not yet modeled
    well enough by the current aggregated topology

### Safe summary for tomorrow

- The model is stronger on stadium and arena ingress than on convention-style
  registration flow.
- The back-test supports "theory-grounded and back-tested against public event
  reporting."
- The back-test does not support "fully validated" or "predicts every event
  accurately."

## What The Team Can Safely Claim

- Metis runs 1,000 Monte Carlo trials per scenario and surfaces uncertainty on
  core operational outputs such as wait and congestion.
- Metis supports snapshot simulation, temporal lifecycle simulation, what-if
  deltas, direct compare, stress tests, and scenario-aware chat.
- The system is theory-grounded, source-tagged, and explicit about what is live
  data, cached data, literature, or heuristic.

## What The Team Should Not Claim

- Do not say "1,000 scenarios in seconds." Say "1,000 Monte Carlo trials per
  scenario in seconds."
- Do not say "under two seconds" without naming the benchmark case.
- Do not say "validated" without immediately qualifying that validation is
  limited to public-event back-checks rather than venue-owned operational logs.
- Do not say uncertainty bands exist on every metric. They do not.
- Do not use CES as the flagship accuracy example.

## Recommended One-Line Pitch Language

"Metis is a venue-operations decision engine that runs 1,000 Monte Carlo
trials per scenario, layers in venue/weather/traffic context, and returns
wait, safety, revenue, and recommendation outputs with explicit provenance."
