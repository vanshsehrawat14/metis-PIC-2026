## Metric Audit - 2026-04-22

This note captures the April 22, 2026 hardening pass on the Metis metrics
stack. It is not a pitch document. It records what changed, why it changed,
and what behavior is now protected by tests.

### Scope

- `simulation/metrics.py`
- `simulation/network.py`
- `simulation/temporal.py`
- `api/engine_bridge.py`
- `web/src/App.jsx`
- `web/src/styles/globals.css`
- `tests/test_api.py`
- `tests/test_metrics.py`
- `tests/test_temporal.py`
- `tests/test_persistence.py`

### Corrections

1. Safety risk is no longer allowed to jump to "critical" just because a
   30-minute planning target was treated like a hard 100 percent risk
   boundary. The current model uses:
   - structural envelope = `max(crush, flow, evac)`
   - evacuation risk = zero at the 30-minute planning target, then ramps over
     the next 60 minutes
   - reported safety = `max(structural_srs, temporal_peak_srs)` when the
     temporal engine sees a worse short-window spike than the steady-state
     snapshot

2. Revenue is now presented as downside at risk, not gross event revenue.
   Positive future-demand lift is reported separately and excluded from the
   downside total.

3. Current-event revenue stress uses the right operating phase when temporal
   data is available:
   - concessions use event-phase concession waits
   - merchandise uses event-phase corridor density
   This prevents ingress-only snapshots from pretending to be in-event
   commercial stress.

4. Venue throughput is no longer double-counted across serial ingress stages.
   Snapshot throughput is bounded by the slowest entry stage instead of summing
   ticketing and security throughput for the same attendee flow.

5. Compare and what-if responses now carry service-rate provenance on the
   modified branch as well, so a modified result cannot silently drop the
   calibration tier used by the engine.

6. Frontend labels and fallbacks were tightened:
   - revenue card wording now matches downside semantics
   - safety fallback labels now treat fractional SRS scores as fractions and
     use the same thresholds as the backend
   - what-if empty state now uses the full right column intentionally instead
     of leaving dead space

### Regression cases now covered

- Allegiant NFL baseline snapshot at 61,000 attendance:
  - wait remains below the old degenerate range
  - safety does not report a critical state
  - downside-at-risk stays near zero while positive future-demand lift is
    separated

- Allegiant NFL temporal run at 61,000 attendance:
  - temporal peak safety is surfaced explicitly
  - reported safety stays below the old critical behavior unless the temporal
    spike truly justifies it

- Modified what-if and compare responses:
  - service-rate provenance is preserved on the modified branch

### Remaining limits

- Revenue baselines still rely on industry midpoints unless client POS / CRM
  data is integrated.
- Service-rate calibration still rests on literature or a small public-event
  back-calibration set, not a venue's own scanner logs.
- This audit hardens math and provenance; it does not claim that every venue
  input is client-specific or live.
