"""
map.py — PyDeck 3D column map of the Las Vegas F1 Strip circuit.
No Mapbox token required (uses CARTO dark-matter style).
"""

import pydeck as pdk

# 12 key locations along the Las Vegas Grand Prix circuit
F1_CIRCUIT_LOCATIONS = [
    {"name": "Start/Finish — Koval Lane",   "lat": 36.1024, "lon": -115.1702, "outdoor": 1.00, "transit": 0.65},
    {"name": "Turn 1 — Sands Ave",          "lat": 36.1106, "lon": -115.1704, "outdoor": 1.00, "transit": 0.72},
    {"name": "Wynn Las Vegas Chicane",       "lat": 36.1272, "lon": -115.1684, "outdoor": 0.90, "transit": 0.78},
    {"name": "Paddock — MSG Sphere",         "lat": 36.1303, "lon": -115.1617, "outdoor": 0.75, "transit": 0.70},
    {"name": "The Strip — Flamingo Rd",      "lat": 36.1162, "lon": -115.1726, "outdoor": 0.95, "transit": 0.80},
    {"name": "Caesars Palace Complex",       "lat": 36.1162, "lon": -115.1745, "outdoor": 0.80, "transit": 0.85},
    {"name": "Bellagio Fountain Corner",     "lat": 36.1126, "lon": -115.1767, "outdoor": 0.85, "transit": 0.88},
    {"name": "MGM Grand Gate",              "lat": 36.1022, "lon": -115.1707, "outdoor": 0.70, "transit": 0.82},
    {"name": "Mandalay Bay Hairpin",         "lat": 36.0906, "lon": -115.1721, "outdoor": 0.95, "transit": 0.60},
    {"name": "Tropicana Interchange",        "lat": 36.0989, "lon": -115.1716, "outdoor": 0.90, "transit": 0.74},
    {"name": "Park MGM Straight",            "lat": 36.1027, "lon": -115.1734, "outdoor": 1.00, "transit": 0.76},
    {"name": "Harmon Ave Kink",              "lat": 36.1079, "lon": -115.1723, "outdoor": 1.00, "transit": 0.71},
]

# Volt-green → amber → red gradient (RGB)
def _risk_color(risk: float) -> list:
    """Map 0–1 risk to green (low) → yellow → red (high)."""
    r = int(risk * 255)
    g = int((1 - risk) * 200 + 55)
    b = 30
    return [r, g, b, 210]


def build_f1_map(
    weather_risk: float,
    traffic_stress: float,
    attendance_fraction: float,
    congestion_mean: float,
) -> pdk.Deck:
    """
    Build a PyDeck ColumnLayer map of the F1 circuit with risk-weighted
    columns at each key location.

    Parameters
    ----------
    weather_risk        : 0–1, from environment generator
    traffic_stress      : 0–1, from environment generator
    attendance_fraction : actual / capacity (utilization proxy)
    congestion_mean     : 0–1, from simulation output
    """
    rows = []
    for loc in F1_CIRCUIT_LOCATIONS:
        # Each location has its own exposure weighting
        local_risk = (
            loc["outdoor"] * weather_risk * 0.35
            + (1 - loc["transit"]) * traffic_stress * 0.35
            + attendance_fraction * congestion_mean * 0.30
        )
        local_risk = min(max(local_risk, 0.0), 1.0)

        # Column height scales with risk (max 400 m visual units)
        col_height = 60 + local_risk * 340

        rows.append({
            "position"  : [loc["lon"], loc["lat"]],
            "name"      : loc["name"],
            "risk"      : round(local_risk, 3),
            "elevation" : col_height,
            "color"     : _risk_color(local_risk),
        })

    layer = pdk.Layer(
        "ColumnLayer",
        data=rows,
        get_position="position",
        get_elevation="elevation",
        elevation_scale=1,
        radius=55,
        get_fill_color="color",
        pickable=True,
        auto_highlight=True,
        extruded=True,
    )

    view = pdk.ViewState(
        latitude=36.1100,
        longitude=-115.1720,
        zoom=14.2,
        pitch=52,
        bearing=-15,
    )

    tooltip = {
        "html": "<b>{name}</b><br/>Risk index: {risk}",
        "style": {
            "background": "#111111",
            "color"     : "#c8f135",
            "font-family": "Inter, sans-serif",
            "font-size" : "12px",
            "padding"   : "6px 10px",
        },
    }

    return pdk.Deck(
        layers=[layer],
        initial_view_state=view,
        map_style="https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
        tooltip=tooltip,
    )
