# Claims Fact Check

Reviewed against the current Vane operator-facing claims on
2026-04-23.

This is the redline sheet for today. The goal is not softer ambition. The
goal is zero unsupported claims.

## Safe Claims

- Vane is a browser-based decision-support system for venue operations.
- It models wait, congestion, safety, experience, and modeled downside-at-risk.
- It supports snapshot simulation, temporal lifecycle simulation, what-if
  analysis, direct compare, and stress tests.
- It uses public venue profiles plus weather, traffic, service-rate, and event
  context with explicit provenance.
- It is already localized to 17 Las Vegas venue profiles.

## Claims To Rewrite Before External Use

- Replace:
  `1,000 scenarios in seconds`
  With:
  `1,000 Monte Carlo trials per scenario in seconds`

- Replace:
  `Every recommendation has a confidence band`
  With:
  `Core operational metrics carry P10/P90 bands, and recommendations are ranked by impact`

- Replace:
  `Under two seconds`
  With:
  `Measured in seconds on arena-scale cases; runtime varies by venue and mode`

- Replace:
  `No legal obstacles by design`
  With:
  `Built on public data and explicit provenance to reduce privacy risk, but deployment still needs venue-specific legal and operational review`

- Replace:
  `Government grade from day one`
  With:
  `Built for transparent, auditable decision support from day one`

- Replace:
  `Makes the next Astroworld impossible`
  With:
  `Designed to surface operational risk early enough to reduce preventable failures`

- Replace:
  `Validated`
  With:
  `Theory-grounded and back-tested against public event reporting, with known limits`

## Claims That Need Outside Evidence

- Any named pilot, signed LOI, or customer commitment
- Any statement like `we are in talks with 3 venues to pilot` unless you can independently substantiate it today
- Any hard pricing, TAM/SAM/SOM, or revenue forecast
- Any startup-cost or financial model number that is not backed by a separate worksheet you are willing to defend live
- Any statement that the product is a regulatory or legal sign-off tool
- Any competitor claim outside the categories documented in `docs/competitive.md`

## Best Accuracy Story

Use this wording if operators, investors, or technical reviewers ask about accuracy:

"We are strongest where the structure matches the problem well: arena and
stadium ingress with sourced venue profiles, queueing-network math, and public
weather/traffic context. We are weaker where the current topology is too
aggregated, especially convention registration flow. That is why we describe
Vane as decision support, not ground truth."

## Best Speed Story

Use this wording if operators, investors, or technical reviewers ask about runtime:

"The snapshot engine runs 1,000 Monte Carlo trials per scenario and returns in
seconds on the benchmarked cases we tested. Fast temporal mode is also
sub-second to low-second depending on venue size. Deep temporal mode is slower
because it adds uncertainty sweeps at critical lifecycle points."

## Best Data Story

Use this wording if operators, investors, or technical reviewers ask where the numbers come from:

"Every run is built from a mix of sourced venue data, live or cached external
context, queueing and crowd-management formulas, and explicit heuristics where
direct client data does not exist. We separate those categories on purpose so
the model never pretends a heuristic is a measurement."
