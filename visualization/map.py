"""
map.py — PyDeck 3D column maps for CivicSim.
  build_f1_map()   — Las Vegas F1 Strip circuit (12 key locations)
  build_city_map() — Generic city crown for any other location

No Mapbox token required (uses CARTO dark-matter style).
"""
import math
import pydeck as pdk

_CARTO_DARK = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json"

_TOOLTIP_STYLE = {
    "background" : "#111111",
    "color"      : "#c8f135",
    "font-family": "Inter, sans-serif",
    "font-size"  : "12px",
    "padding"    : "6px 10px",
    "border"     : "1px solid #1a1a1a",
}


def _risk_color(risk: float) -> list:
    """Volt-green (low) → amber → red (high). Returns [R, G, B, A]."""
    risk = max(0.0, min(1.0, risk))
    if risk < 0.5:
        # green → yellow
        r = int(risk * 2 * 255)
        g = int(200 + (1 - risk * 2) * 55)
    else:
        # yellow → red
        r = 255
        g = int((1 - (risk - 0.5) * 2) * 200)
    b  = 20
    a  = 200
    return [r, g, b, a]


# 12 key locations along the Las Vegas Grand Prix circuit
_F1_CIRCUIT = [
    {"name": "Start/Finish — Koval Lane",  "lat": 36.1024, "lon": -115.1702, "outdoor": 1.00, "transit": 0.65},
    {"name": "Turn 1 — Sands Ave",         "lat": 36.1106, "lon": -115.1704, "outdoor": 1.00, "transit": 0.72},
    {"name": "Wynn Chicane",               "lat": 36.1272, "lon": -115.1684, "outdoor": 0.90, "transit": 0.78},
    {"name": "MSG Sphere — Paddock",        "lat": 36.1303, "lon": -115.1617, "outdoor": 0.75, "transit": 0.70},
    {"name": "Strip — Flamingo Rd",         "lat": 36.1162, "lon": -115.1726, "outdoor": 0.95, "transit": 0.80},
    {"name": "Caesars Palace Complex",      "lat": 36.1162, "lon": -115.1745, "outdoor": 0.80, "transit": 0.85},
    {"name": "Bellagio Fountain Corner",    "lat": 36.1126, "lon": -115.1767, "outdoor": 0.85, "transit": 0.88},
    {"name": "MGM Grand Gate",             "lat": 36.1022, "lon": -115.1707, "outdoor": 0.70, "transit": 0.82},
    {"name": "Mandalay Bay Hairpin",        "lat": 36.0906, "lon": -115.1721, "outdoor": 0.95, "transit": 0.60},
    {"name": "Tropicana Interchange",       "lat": 36.0989, "lon": -115.1716, "outdoor": 0.90, "transit": 0.74},
    {"name": "Park MGM Straight",           "lat": 36.1027, "lon": -115.1734, "outdoor": 1.00, "transit": 0.76},
    {"name": "Harmon Ave Kink",             "lat": 36.1079, "lon": -115.1723, "outdoor": 1.00, "transit": 0.71},
]


def build_f1_map(
    weather_risk: float,
    traffic_stress: float,
    attendance_fraction: float,
    congestion_mean: float,
) -> pdk.Deck:
    """
    3D column map of the F1 Las Vegas Strip circuit.
    Column height and color scale with local congestion risk.
    """
    rows = []
    for loc in _F1_CIRCUIT:
        local_risk = (
            loc["outdoor"] * weather_risk    * 0.30
            + (1 - loc["transit"]) * traffic_stress * 0.30
            + attendance_fraction  * congestion_mean * 0.40
        )
        local_risk  = min(max(local_risk, 0.0), 1.0)
        col_height  = 60 + local_risk * 380

        rows.append({
            "position" : [loc["lon"], loc["lat"]],
            "name"     : loc["name"],
            "risk_pct" : round(local_risk * 100, 1),
            "elevation": col_height,
            "color"    : _risk_color(local_risk),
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

    return pdk.Deck(
        layers=[layer],
        initial_view_state=view,
        map_style=_CARTO_DARK,
        tooltip={"html": "<b>{name}</b><br/>Risk: {risk_pct}%", "style": _TOOLTIP_STYLE},
    )


def build_city_map(
    lat: float,
    lon: float,
    weather_risk: float,
    traffic_stress: float,
    attendance_fraction: float,
    congestion_mean: float = None,
    location_name: str = "",
) -> pdk.Deck:
    """
    Generic city crown map for non-Vegas locations.
    Creates concentric rings of 3D columns around the venue center:
      - Inner ring (9 cols, 200m radius): high-detail zone
      - Outer ring (12 cols, 600m radius): perimeter context
    """
    if congestion_mean is None:
        congestion_mean = attendance_fraction * 0.85

    R_inner = 0.0018   # ~200m
    R_outer = 0.0054   # ~600m

    rows = []

    # Center pillar — tallest
    center_risk = min(1.0, attendance_fraction * 0.55 + congestion_mean * 0.45)
    rows.append({
        "position" : [lon, lat],
        "name"     : location_name or "Venue Center",
        "risk_pct" : round(center_risk * 100, 1),
        "elevation": 80 + center_risk * 460,
        "color"    : _risk_color(center_risk),
    })

    # Inner ring — 8 columns
    for i in range(8):
        angle  = 2 * math.pi * i / 8
        plat   = lat + R_inner * math.cos(angle)
        plon   = lon + R_inner * math.sin(angle)
        # Cardinal directions have different traffic exposure
        dir_w  = 0.65 + 0.35 * abs(math.cos(angle))   # N/S more weather-exposed
        dir_t  = 0.65 + 0.35 * abs(math.sin(angle))   # E/W more traffic-exposed
        risk   = min(1.0,
            weather_risk    * 0.30 * dir_w
            + traffic_stress  * 0.35 * dir_t
            + attendance_fraction * 0.35
        )
        rows.append({
            "position" : [plon, plat],
            "name"     : f"Zone {i+1}",
            "risk_pct" : round(risk * 100, 1),
            "elevation": 30 + risk * 300,
            "color"    : _risk_color(risk),
        })

    # Outer ring — 12 columns (context / perimeter)
    for i in range(12):
        angle = 2 * math.pi * i / 12
        plat  = lat + R_outer * math.cos(angle)
        plon  = lon + R_outer * math.sin(angle)
        risk  = min(1.0,
            weather_risk    * 0.35 * (0.5 + 0.5 * abs(math.cos(angle)))
            + traffic_stress  * 0.35 * (0.5 + 0.5 * abs(math.sin(angle)))
            + attendance_fraction * 0.30
        )
        rows.append({
            "position" : [plon, plat],
            "name"     : f"Perimeter {i+1}",
            "risk_pct" : round(risk * 100, 1),
            "elevation": 15 + risk * 140,
            "color"    : _risk_color(risk),
        })

    layer = pdk.Layer(
        "ColumnLayer",
        data=rows,
        get_position="position",
        get_elevation="elevation",
        elevation_scale=1,
        radius=60,
        get_fill_color="color",
        pickable=True,
        auto_highlight=True,
        extruded=True,
    )

    # Choose zoom level based on whether coords look valid
    zoom = 14.0 if abs(lat) > 0.1 else 2.0

    view = pdk.ViewState(
        latitude  = lat,
        longitude = lon,
        zoom      = zoom,
        pitch     = 52,
        bearing   = 10,
    )

    return pdk.Deck(
        layers=[layer],
        initial_view_state=view,
        map_style=_CARTO_DARK,
        tooltip={"html": "<b>{name}</b><br/>Risk: {risk_pct}%", "style": _TOOLTIP_STYLE},
    )
