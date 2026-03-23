"""
Synthetic environment generator.
Derives weather risk, traffic stress, and parking from location text + time + date.
Location is hashed for consistency — "Miami" always returns higher heat risk than "Denver".
Known cities have hand-tuned base profiles; unknown locations fall back to the hash.
"""
import datetime
import hashlib

# Hand-tuned climate/density profiles for common venues
_PROFILES = {
    "miami":            {"weather": 0.65, "heat": True},
    "miami beach":      {"weather": 0.68, "heat": True},
    "las vegas":        {"weather": 0.48, "heat": True},
    "las vegas strip":  {"weather": 0.52, "heat": True},
    "phoenix":          {"weather": 0.58, "heat": True},
    "houston":          {"weather": 0.62, "heat": True},
    "dallas":           {"weather": 0.54, "heat": True},
    "atlanta":          {"weather": 0.52, "heat": True},
    "dubai":            {"weather": 0.75, "heat": True},
    "singapore":        {"weather": 0.68, "heat": True},
    "sydney":           {"weather": 0.42, "heat": True},
    "new york":         {"weather": 0.40, "heat": False},
    "new york city":    {"weather": 0.40, "heat": False},
    "nyc":              {"weather": 0.40, "heat": False},
    "chicago":          {"weather": 0.50, "heat": False},
    "los angeles":      {"weather": 0.30, "heat": False},
    "san francisco":    {"weather": 0.28, "heat": False},
    "seattle":          {"weather": 0.60, "heat": False},
    "denver":           {"weather": 0.44, "heat": False},
    "london":           {"weather": 0.55, "heat": False},
    "paris":            {"weather": 0.42, "heat": False},
    "berlin":           {"weather": 0.44, "heat": False},
    "tokyo":            {"weather": 0.45, "heat": False},
    "toronto":          {"weather": 0.48, "heat": False},
    "montreal":         {"weather": 0.50, "heat": False},
}


def generate_environment(
    location: str,
    start_time: datetime.time,
    event_date: datetime.date,
) -> dict:
    """
    Returns a dict of synthesized environmental factors:
      weather_risk   (0–1): probability of weather disruption
      traffic_stress (0–1): 0 = clear roads, 1 = gridlock
      transit        (0–1): engine input (inverse of traffic_stress)
      parking        (0–1): parking availability fraction
      weather_label  : human-readable weather description
      traffic_label  : human-readable traffic description
    """
    key = location.lower().strip()

    # ── Base weather from profile or location hash ────────────────────────────
    if key in _PROFILES:
        base_weather = _PROFILES[key]["weather"]
        heat_city    = _PROFILES[key]["heat"]
    else:
        loc_hash     = int(hashlib.md5(key.encode()).hexdigest(), 16) % 100
        base_weather = 0.20 + (loc_hash / 100.0) * 0.50
        heat_city    = loc_hash > 55

    # ── Season modifier ───────────────────────────────────────────────────────
    month = event_date.month
    if heat_city and month in [6, 7, 8]:
        season_bump = 0.25   # summer in a hot city
    elif not heat_city and month in [12, 1, 2]:
        season_bump = 0.18   # winter in a temperate city
    elif month in [3, 4, 5, 9, 10, 11]:
        season_bump = 0.00   # shoulder seasons
    else:
        season_bump = 0.08

    weather_risk = float(min(1.0, base_weather + season_bump))

    # ── Traffic stress from time of day ───────────────────────────────────────
    hour = start_time.hour
    if 7 <= hour <= 9:
        traffic_stress = 0.85   # morning rush
    elif 16 <= hour <= 19:
        traffic_stress = 0.90   # evening rush (worst)
    elif 11 <= hour <= 14:
        traffic_stress = 0.55   # midday
    elif 22 <= hour or hour <= 5:
        traffic_stress = 0.15   # late-night / early morning
    else:
        traffic_stress = 0.38   # off-peak daytime

    # Weekends have less commuter traffic
    if event_date.weekday() >= 5:
        traffic_stress *= 0.72

    traffic_stress = float(min(1.0, traffic_stress))

    # ── Parking availability ──────────────────────────────────────────────────
    density_proxy = base_weather * 0.4   # denser cities tend to have worse parking
    parking       = float(max(0.08, 1.0 - traffic_stress * 0.65 - density_proxy * 0.35))

    # ── Human-readable labels ─────────────────────────────────────────────────
    if weather_risk >= 0.65:
        weather_label = "High Disruption Risk"
    elif weather_risk >= 0.40:
        weather_label = "Moderate Risk"
    else:
        weather_label = "Favorable Conditions"

    if traffic_stress >= 0.75:
        traffic_label = "Rush Hour — Severe"
    elif traffic_stress >= 0.55:
        traffic_label = "Moderate Congestion"
    elif traffic_stress >= 0.30:
        traffic_label = "Light Traffic"
    else:
        traffic_label = "Clear Roads"

    return {
        "weather_risk":   weather_risk,
        "traffic_stress": traffic_stress,
        "transit":        1.0 - traffic_stress,   # engine input: 1=good, 0=gridlock
        "parking":        parking,
        "weather_label":  weather_label,
        "traffic_label":  traffic_label,
        "heat_city":      heat_city,
    }
