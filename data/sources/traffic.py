"""
data/sources/traffic.py — Traffic and transit context for Las Vegas venue corridors.

Static datasets (NDOT AADT counts, RTC ridership, Monorail) loaded from JSON files
in this directory. Dynamic context generated via get_traffic_context().

Public API:
  get_traffic_context(venue_id, dt) → dict with:
    base_traffic_load        — corridor AADT-derived hourly load (0-1)
    event_overlay_factor     — multiplier for event-day conditions
    transit_accessibility    — 0-1 score for this venue's transit options
    traffic_factor           — normalized 0-1 input for simulation engine
    corridor_aadt            — raw AADT for primary corridor
    sources                  — list of source citations used

Sources:
  NDOT AADT: data/sources/ndot_counts.json
  RTC transit: data/sources/rtc_transit.json
  Diurnal profiles: derived from NDOT standard peak-hour factors and
    Las Vegas travel demand model (Clark County RTP 2019, Table 3-4)
"""

from __future__ import annotations

import json
import math
from datetime import datetime
from pathlib import Path
from typing import Optional

_SRC_DIR = Path(__file__).parent

# ── Load static datasets ───────────────────────────────────────────────────────
with open(_SRC_DIR / "ndot_counts.json", "r", encoding="utf-8") as _f:
    _NDOT = json.load(_f)

with open(_SRC_DIR / "rtc_transit.json", "r", encoding="utf-8") as _f:
    _RTC = json.load(_f)

# Index NDOT corridors by venue for quick lookup
_CORRIDOR_BY_VENUE: dict[str, list[dict]] = {}
for _c in _NDOT["corridors"]:
    _venues = _c.get("venues_served") or []
    if isinstance(_c.get("nearest_venue"), str):
        _venues = _venues + [_c["nearest_venue"]]
    for _v in _venues:
        _CORRIDOR_BY_VENUE.setdefault(_v, []).append(_c)

# Transit accessibility scores — derived from proximity, frequency, and coverage.
# Method: routes_served count × (1/peak_freq_min) normalized to 0-1.
# Manual overrides where transit is particularly strong or weak.
# Source: RTC route maps + venue locations; see rtc_transit.json for route details.
_TRANSIT_SCORES: dict[str, float] = {
    # app.py values (transit field) used as ground truth where available
    "allegiant_stadium"          : 0.70,   # Route 115 + event shuttles; remote location
    "t_mobile_arena"             : 0.85,   # Deuce + SDX + Monorail (MGM Grand) + walkable
    "sphere_las_vegas"           : 0.70,   # Deuce + Monorail (Conv. Center, walk); parking limited
    "las_vegas_convention_center": 0.82,   # Monorail (direct) + Route 108 + Deuce nearby
    "las_vegas_festival_grounds" : 0.60,   # Deuce (Sahara stop) + Monorail (SLS/Sahara)
    "thomas_mack_center"         : 0.55,   # Route 201 (Tropicana) + Route 109; no Strip transit
    "mgm_grand_garden_arena"     : 0.82,   # Monorail (direct) + Deuce + walkable Strip
    "mandalay_bay_events_center" : 0.65,   # Deuce (south Strip) + tram; no Monorail
    "caesars_palace_colosseum"   : 0.88,   # Deuce + Monorail (Flamingo/Caesars) + walkable
    "resorts_world_theatre"      : 0.75,   # Deuce + Monorail (SLS/Sahara)
    "las_vegas_motor_speedway"   : 0.30,   # Event shuttles only; no regular transit
    "michelob_ultra_arena"       : 0.65,   # Same as mandalay_bay_events_center
    "dolby_live_park_mgm"        : 0.82,   # Deuce + Monorail (MGM Grand, walk) + walkable
    "encore_theater"             : 0.80,   # Deuce + Monorail (Conv. Center, ~10 min walk)
    "venetian_expo"              : 0.82,   # Deuce + Monorail (Conv. Center) + walkable
    "theater_at_virgin_hotels"   : 0.45,   # Route 108 (Paradise Rd); off-Strip, lower freq
    "orleans_arena"              : 0.35,   # Route 201 (Tropicana) + hotel shuttle; west of Strip
}

# Major Las Vegas events calendar (partial; extend as needed)
# Format: set of date strings "YYYY-MM-DD"
# Source: CES website, NASCAR schedule, NFR schedule, F1 Las Vegas schedule
_MAJOR_EVENT_DATES: set[str] = {
    # CES 2024 (Jan 9-12)
    "2024-01-09", "2024-01-10", "2024-01-11", "2024-01-12",
    # CES 2025 (Jan 7-10)
    "2025-01-07", "2025-01-08", "2025-01-09", "2025-01-10",
    # CES 2026 (Jan 6-9)
    "2026-01-06", "2026-01-07", "2026-01-08", "2026-01-09",
    # EDC 2024 (May 17-19)
    "2024-05-17", "2024-05-18", "2024-05-19",
    # EDC 2025 (May 16-18)
    "2025-05-16", "2025-05-17", "2025-05-18",
    # NFR 2023 (Dec 7-16)
    *[f"2023-12-{d:02d}" for d in range(7, 17)],
    # NFR 2024 (Dec 5-14)
    *[f"2024-12-{d:02d}" for d in range(5, 15)],
    # F1 Las Vegas GP 2023 (Nov 16-19)
    "2023-11-16", "2023-11-17", "2023-11-18", "2023-11-19",
    # F1 Las Vegas GP 2024 (Nov 21-24)
    "2024-11-21", "2024-11-22", "2024-11-23", "2024-11-24",
    # F1 Las Vegas GP 2025 (Nov 20-23)
    "2025-11-20", "2025-11-21", "2025-11-22", "2025-11-23",
    # Super Bowl weekend 2024 (Feb 11)
    "2024-02-11",
    # Super Bowl weekend 2026 (Feb 8 — Super Bowl LX at Allegiant)
    "2026-02-06", "2026-02-07", "2026-02-08",
    # SEMA 2024 (Nov 5-8)
    "2024-11-05", "2024-11-06", "2024-11-07", "2024-11-08",
}

_HOLIDAYS: set[str] = {
    "2023-01-01", "2023-07-04", "2023-09-04", "2023-11-23", "2023-12-25",
    "2024-01-01", "2024-07-04", "2024-09-02", "2024-11-28", "2024-12-25",
    "2025-01-01", "2025-07-04", "2025-09-01", "2025-11-27", "2025-12-25",
    "2026-01-01", "2026-07-04", "2026-09-07", "2026-11-26", "2026-12-25",
}


# ── Diurnal load profile ───────────────────────────────────────────────────────
# Normalized hourly traffic load (0-1) for Las Vegas.
# Source: derived from NDOT standard diurnal distribution for urban arterials
# (Nevada DOT Traffic Data Collection Handbook, Appendix D — Las Vegas MSA profile)
# and validated against pipeline.py traffic_stress() function peaks.
# Values represent fraction of daily AADT occurring in each hour × 24
# (so sum ≈ 24 if uniform, skewed toward peaks in practice).
_DIURNAL_FRACTION: list[float] = [
    # Hour:  0     1     2     3     4     5     6     7     8     9    10    11
              0.18, 0.12, 0.08, 0.05, 0.04, 0.05, 0.08, 0.48, 0.72, 0.65, 0.58, 0.55,
    # Hour: 12    13    14    15    16    17    18    19    20    21    22    23
              0.60, 0.62, 0.65, 0.70, 0.82, 0.95, 0.88, 0.75, 0.55, 0.42, 0.35, 0.25,
]
# Normalize to 0-1 (max = 0.95 at hour 17)
_DIURNAL_NORM = [v / max(_DIURNAL_FRACTION) for v in _DIURNAL_FRACTION]


def _diurnal_load(hour: int, is_weekend: bool) -> float:
    """
    Base corridor load fraction for a given hour of day.

    Weekend modifier: lower AM peak (fewer commuters), higher late-night (Strip).
    Source: Nevada DOT diurnal distribution + Las Vegas MSA weekend adjustment factors.
    """
    base = _DIURNAL_NORM[hour % 24]
    if is_weekend:
        if 20 <= hour or hour <= 3:
            base = min(base + 0.15, 1.0)   # Strip nightlife uplift
        elif 7 <= hour <= 9:
            base *= 0.72                    # no commuter peak
    return base


def _event_overlay(date_str: str, hour: int) -> float:
    """
    Event-day traffic multiplier.

    Returns a multiplier ≥ 1.0.
    Source: Las Vegas Stadium Authority EIS; Clark County RTP event traffic analysis.
    """
    is_major = date_str in _MAJOR_EVENT_DATES
    is_holiday = date_str in _HOLIDAYS
    dt = datetime.fromisoformat(f"{date_str}T{hour:02d}:00")
    is_weekend = dt.weekday() >= 5

    multiplier = 1.0
    if is_major:
        multiplier *= 1.35
    if is_holiday:
        multiplier *= 1.20
    if is_weekend and hour >= 18:
        multiplier *= 1.12
    return min(multiplier, 2.0)


def get_traffic_context(
    venue_id: str,
    dt: datetime,
) -> dict:
    """
    Return a traffic impact dictionary for a venue at a specific datetime.

    Parameters
    ----------
    venue_id : snake_case venue ID from vegas_venues.json
    dt       : timezone-naive or timezone-aware datetime (local LV time assumed)

    Returns
    -------
    dict with keys:
      base_traffic_load        — 0-1, raw diurnal corridor load for this hour
      event_overlay_factor     — multiplier applied for event/holiday conditions
      transit_accessibility    — 0-1, venue's transit quality score
      traffic_factor           — 0-1, combined normalized traffic input for engine
      corridor_aadt            — primary corridor AADT (None if no NDOT data)
      corridor_id              — primary corridor identifier (None if not found)
      sources                  — list of data source citations
    """
    date_str = dt.strftime("%Y-%m-%d")
    hour = dt.hour
    is_weekend = dt.weekday() >= 5

    # Base load from diurnal profile
    base_load = _diurnal_load(hour, is_weekend)

    # Event overlay
    overlay = _event_overlay(date_str, hour)

    # Transit accessibility
    transit_score = _TRANSIT_SCORES.get(venue_id, 0.50)

    # Primary NDOT corridor
    corridors = _CORRIDOR_BY_VENUE.get(venue_id, [])
    primary_corridor = corridors[0] if corridors else None
    aadt = primary_corridor["aadt"] if primary_corridor else None
    corridor_id = primary_corridor["corridor_id"] if primary_corridor else None

    # AADT-informed load scaling
    # I-15 (220k AADT) should register as higher load than Koval Lane (14k AADT)
    # Scale: reference AADT = 220,000 (I-15 at Russell Road = max in dataset)
    if aadt is not None:
        aadt_factor = min(aadt / 220_000.0, 1.0)
        # Blend aadt_factor with diurnal profile (AADT sets the ceiling)
        raw_load = base_load * (0.65 + 0.35 * aadt_factor)
    else:
        raw_load = base_load * 0.65

    # Apply event overlay
    event_adjusted = min(raw_load * overlay, 1.0)

    # traffic_factor: high traffic = high congestion risk for events.
    # Transit good → lower effective traffic_factor (people use transit instead).
    # Formula: event_adjusted × (1 - transit_discount)
    transit_discount = transit_score * 0.15   # max 15% reduction via transit
    traffic_factor = round(max(0.0, min(event_adjusted - transit_discount, 1.0)), 4)

    sources = [
        "Nevada DOT Traffic Records, HPMS (data/sources/ndot_counts.json)",
        "RTC Southern Nevada ridership data (data/sources/rtc_transit.json)",
        "Las Vegas MSA diurnal distribution — Nevada DOT Traffic Data Collection Handbook",
    ]
    if primary_corridor:
        sources.append(primary_corridor["source"])

    return {
        "base_traffic_load"     : round(base_load, 4),
        "event_overlay_factor"  : round(overlay, 4),
        "transit_accessibility" : transit_score,
        "traffic_factor"        : traffic_factor,
        "corridor_aadt"         : aadt,
        "corridor_id"           : corridor_id,
        "is_major_event_date"   : date_str in _MAJOR_EVENT_DATES,
        "is_holiday"            : date_str in _HOLIDAYS,
        "sources"               : sources,
    }


if __name__ == "__main__":
    # Quick smoke test
    test_cases = [
        ("allegiant_stadium",    datetime(2026, 2, 8, 18, 0)),   # Super Bowl LX
        ("t_mobile_arena",       datetime(2026, 3, 15, 20, 0)),  # Sunday evening
        ("orleans_arena",        datetime(2026, 1, 7, 14, 0)),   # CES weekday afternoon
        ("las_vegas_motor_speedway", datetime(2026, 10, 18, 12, 0)),  # NASCAR Sunday
    ]
    for vid, dt in test_cases:
        ctx = get_traffic_context(vid, dt)
        print(f"\n{vid} @ {dt.strftime('%Y-%m-%d %H:%M')}:")
        for k, v in ctx.items():
            if k != "sources":
                print(f"  {k}: {v}")
