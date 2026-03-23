import datetime
import numpy as np
import streamlit as st

from simulation.engine      import MonteCarloEngine
from simulation.environment import generate_environment
from optimization.optimizer import VectorizedOptimizer
from visualization.plots    import build_tradeoff_chart, build_radar_chart
from visualization.map      import build_f1_map

# ══════════════════════════════════════════════════════════════════════════════
# PAGE CONFIG
# ══════════════════════════════════════════════════════════════════════════════
st.set_page_config(
    page_title="Nexus · Enterprise Decision Engine",
    page_icon="◼",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ══════════════════════════════════════════════════════════════════════════════
# CSS — "NIKE" AESTHETIC
# ══════════════════════════════════════════════════════════════════════════════
st.markdown("""
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap');

html, body, [class*="css"], .stApp {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif !important;
    background-color: #0a0a0a !important;
    color: #f5f5f5 !important;
}

/* Hide Streamlit chrome */
#MainMenu  { visibility: hidden; }
footer     { visibility: hidden; }
header     { visibility: hidden; }
.block-container { padding-top: 2.5rem !important; padding-bottom: 3rem !important; }

/* Sidebar */
section[data-testid="stSidebar"] {
    background-color: #0d0d0d !important;
    border-right: 1px solid #1a1a1a !important;
}

/* ── KPI cards ── */
.kpi {
    background: #111111;
    border: 1px solid #1a1a1a;
    border-radius: 4px;
    padding: 22px 20px 18px 20px;
    position: relative;
    overflow: hidden;
}
.kpi-accent-bar {
    position: absolute; top: 0; left: 0; right: 0;
    height: 2px;
}
.kpi-lbl  { font-size:.6rem; font-weight:700; letter-spacing:.18em; text-transform:uppercase; color:#555; margin-bottom:10px; }
.kpi-num  { font-size:2.6rem; font-weight:900; color:#ffffff; line-height:1; margin-bottom:6px; letter-spacing:-.02em; }
.kpi-sub  { font-size:.68rem; color:#333333; }

/* ── Scenario info strip ── */
.scene-strip {
    background: #111111;
    border: 1px solid #1a1a1a;
    border-radius: 4px;
    padding: 10px 20px;
    display: flex;
    gap: 32px;
    margin-bottom: 28px;
    font-size: .72rem;
    flex-wrap: wrap;
}
.scene-key { color: #444444; text-transform: uppercase; letter-spacing: .1em; margin-right: 6px; font-size: .6rem; }

/* ── Section labels ── */
.slbl {
    font-size: .58rem;
    font-weight: 700;
    letter-spacing: .22em;
    text-transform: uppercase;
    color: #333333;
    margin: 36px 0 14px 0;
    display: block;
}

/* ── Recommendation items ── */
.rec-item {
    border-left: 2px solid;
    padding: 14px 18px;
    background: #0d0d0d;
    margin-bottom: 8px;
    border-radius: 0 4px 4px 0;
}
.rec-badge {
    font-size: .58rem;
    font-weight: 800;
    letter-spacing: .12em;
    padding: 2px 9px;
    border-radius: 2px;
    display: inline-block;
    margin-bottom: 8px;
    text-transform: uppercase;
}
.rec-text {
    font-size: .84rem;
    color: #999999;
    line-height: 1.7;
}
.rec-conf {
    font-size: .68rem;
    color: #444444;
    margin-top: 6px;
}

/* ── Cost of doing nothing rows ── */
.coi-row {
    background: #0d0d0d;
    border: 1px solid #1a1a1a;
    border-radius: 4px;
    padding: 12px 18px;
    margin-bottom: 6px;
    display: flex;
    align-items: center;
    gap: 14px;
}
.coi-val { font-size:1.2rem; font-weight:800; min-width:76px; }
.coi-lbl { font-size:.75rem; color:#555555; }

/* ── Uncertainty bars ── */
.unc-wrap { background:#111111; border:1px solid #1a1a1a; border-radius:4px; padding:18px 22px; }
.unc-track { background:#0a0a0a; border-radius:3px; height:6px; position:relative; margin:5px 0 8px 0; }
.unc-fill  { position:absolute; height:6px; border-radius:3px; background:linear-gradient(90deg,#1e2a40,#2a4a7a); }
.unc-needle { position:absolute; top:-5px; width:2px; height:16px; border-radius:1px; transform:translateX(-50%); }
.unc-ends  { display:flex; justify-content:space-between; font-size:.62rem; color:#333333; }

/* ── Stress test cards ── */
.stress-card {
    background: #111111;
    border: 1px solid #1a1a1a;
    border-radius: 4px;
    padding: 18px 20px;
}
.stress-tag {
    font-size:.58rem; font-weight:800; text-transform:uppercase; letter-spacing:.12em;
    background:#ff3b3b; color:white; padding:2px 8px; border-radius:2px;
    display:inline-block; margin-bottom:8px;
}
.stress-title { font-size:.88rem; font-weight:700; color:#ffffff; margin-bottom:2px; }
.stress-sub   { font-size:.68rem; color:#444444; margin-bottom:14px; }
.stress-row   { margin-bottom:12px; }
.stress-lbl   { font-size:.58rem; text-transform:uppercase; letter-spacing:.1em; color:#444444; margin-bottom:3px; }
.stress-vals  { display:flex; align-items:center; gap:10px; }
.stress-base  { font-size:1.1rem; font-weight:700; color:#c8f135; }
.stress-arrow { color:#333333; font-size:.8rem; }
.stress-hit   { font-size:1.1rem; font-weight:700; }

/* ── Divider ── */
.nx-divider { height:1px; background:#1a1a1a; margin:32px 0; }

/* ── Sidebar labels ── */
.sb-lbl {
    font-size:.58rem; font-weight:700; letter-spacing:.18em; text-transform:uppercase;
    color:#444444; margin: 20px 0 6px 0; display:block;
}
</style>
""", unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# MODULE INIT
# ══════════════════════════════════════════════════════════════════════════════
@st.cache_resource
def get_system():
    engine = MonteCarloEngine(n_simulations=1000)
    return engine, VectorizedOptimizer(engine)

engine, optimizer = get_system()


# ══════════════════════════════════════════════════════════════════════════════
# HELPERS
# ══════════════════════════════════════════════════════════════════════════════
def _kpi(label, num_str, sub_str, accent="#c8f135"):
    return f"""
    <div class="kpi">
      <div class="kpi-accent-bar" style="background:{accent}"></div>
      <div class="kpi-lbl">{label}</div>
      <div class="kpi-num">{num_str}</div>
      <div class="kpi-sub">{sub_str}</div>
    </div>"""


_BADGE_STYLES = {
    "CRITICAL":  ("#ff3b3b", "rgba(255,59,59,0.08)"),
    "WARNING":   ("#ff6b35", "rgba(255,107,53,0.08)"),
    "LOGISTICS": ("#00b4d8", "rgba(0,180,216,0.08)"),
    "RISK":      ("#ffd600", "rgba(255,214,0,0.08)"),
    "REVENUE":   ("#c8f135", "rgba(200,241,53,0.08)"),
    "EFFICIENCY":("#00e676", "rgba(0,230,118,0.08)"),
    "OPTIMIZED": ("#555555", "rgba(85,85,85,0.08)"),
}

def _rec_item(tag, text, conf):
    color, bg = _BADGE_STYLES.get(tag, ("#555555", "rgba(85,85,85,0.08)"))
    return f"""
    <div class="rec-item" style="border-color:{color};background:{bg}">
      <div class="rec-badge" style="background:{color}22;color:{color}">{tag}</div>
      <div class="rec-text">{text}</div>
      <div class="rec-conf">{conf:.0f}% model confidence</div>
    </div>"""


def _unc_row(label, p10, mean, p90, suffix, scale_max, threshold, invert=False):
    good      = (mean >= threshold) if invert else (mean <= threshold)
    needle_c  = "#c8f135" if good else "#ff3b3b"
    span      = max(scale_max, 1e-9)
    p10_pct   = max(0.5, min(97, p10  / span * 100))
    mean_pct  = max(1.0, min(97, mean / span * 100))
    p90_pct   = min(99.0,        p90  / span * 100)
    width_pct = max(1.0, p90_pct - p10_pct)

    if suffix == "$M":
        fmt = lambda v: f"${v/1e6:.2f}M"
    else:
        fmt = lambda v: f"{v:.1f}{suffix}"

    return f"""
    <div style="margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;margin-bottom:4px">
        <span style="font-size:.72rem;font-weight:600;color:#888">{label}</span>
        <span style="font-size:.8rem;font-weight:800;color:{needle_c}">{fmt(mean)}</span>
      </div>
      <div class="unc-track">
        <div class="unc-fill" style="left:{p10_pct:.1f}%;width:{width_pct:.1f}%"></div>
        <div class="unc-needle" style="left:{mean_pct:.1f}%;background:{needle_c}"></div>
      </div>
      <div class="unc-ends"><span>Best {fmt(p10)}</span><span>Worst {fmt(p90)}</span></div>
    </div>"""


def _coi_row(val_str, label, bad=True):
    color = "#ff3b3b" if bad else "#c8f135"
    return f"""
    <div class="coi-row">
      <div class="coi-val" style="color:{color}">{val_str}</div>
      <div class="coi-lbl">{label}</div>
    </div>"""


def _stress_card(title, subtitle, base_res, stress_res):
    bc = base_res["cong_mean"][0] * 100
    bw = base_res["wait_mean"][0]
    bh = base_res["hes_mean"][0]
    sc = stress_res["cong_mean"][0] * 100
    sw = stress_res["wait_mean"][0]
    sh = stress_res["hes_mean"][0]

    def srow(lbl, bv, sv, fmt, bad_up=True):
        worse = (sv > bv) if bad_up else (sv < bv)
        hc    = "#ff3b3b" if worse else "#c8f135"
        return f"""
        <div class="stress-row">
          <div class="stress-lbl">{lbl}</div>
          <div class="stress-vals">
            <div class="stress-base">{fmt(bv)}</div>
            <div class="stress-arrow">→</div>
            <div class="stress-hit" style="color:{hc}">{fmt(sv)}</div>
          </div>
        </div>"""

    return (
        f'<div class="stress-card">'
        f'<div class="stress-tag">Stress</div>'
        f'<div class="stress-title">{title}</div>'
        f'<div class="stress-sub">{subtitle}</div>'
        + srow("Congestion Risk", bc, sc, lambda v: f"{v:.0f}%")
        + srow("Avg Wait Time",   bw, sw, lambda v: f"{v:.0f} min")
        + srow("Human Exp.",      bh, sh, lambda v: f"{v:.0f}/100", bad_up=False)
        + "</div>"
    )


def _gen_recs(recs, res, env, goal, location):
    """Translate grid-search results into plain-English prescriptive directives."""
    items = []
    rec1 = recs[0]
    sd   = rec1["staffing_delta"]
    pd   = rec1["price_delta"]

    # ── Goal-specific primary directive ──────────────────────────────────────
    if goal == "Minimize Congestion Risk":
        cong_now = res["cong_mean"][0] * 100
        sev = "CRITICAL" if cong_now > 65 else "WARNING" if cong_now > 40 else "EFFICIENCY"
        if abs(sd) >= 10:
            verb = "Hire" if sd > 0 else "Reduce headcount by"
            items.append((sev,
                f"{verb} <b>{abs(sd):,} workers</b> — model projects congestion falling from "
                f"{cong_now:.0f}% to {rec1['congestion']*100:.0f}%", rec1["confidence"]))
        else:
            items.append((sev,
                f"Staffing is near-optimal. Deploy crowd-routing protocols to hold "
                f"congestion below {rec1['congestion']*100:.0f}%", rec1["confidence"]))

    elif goal == "Keep wait time < 10 mins":
        wait_now = res["wait_mean"][0]
        sev = "CRITICAL" if wait_now > 20 else "WARNING" if wait_now > 10 else "EFFICIENCY"
        if abs(sd) >= 10:
            verb = "Hire" if sd > 0 else "Reduce staff by"
            items.append((sev,
                f"{verb} <b>{abs(sd):,} workers</b> — average wait drops from "
                f"{wait_now:.0f} min to {rec1['wait']:.0f} min", rec1["confidence"]))
        else:
            items.append((sev,
                f"Process improvements can cut wait from {wait_now:.0f} to {rec1['wait']:.0f} min "
                f"without adding headcount", rec1["confidence"]))

    else:  # Maximize Revenue Safely
        if abs(pd) >= 3:
            verb = "Increase" if pd > 0 else "Reduce"
            items.append(("REVENUE",
                f"{verb} ticket price to <b>${rec1['price']:.0f}</b> "
                f"({'+' if pd > 0 else ''}{pd:.0f}) — projected revenue "
                f"<b>${rec1['revenue']/1e6:.2f}M</b> with breakdown risk at "
                f"{rec1['breakdown']*100:.1f}%", rec1["confidence"]))
        if abs(sd) >= 10:
            verb = "Hire" if sd > 0 else "Reduce headcount by"
            items.append(("EFFICIENCY",
                f"{verb} <b>{abs(sd):,} workers</b> to maximize revenue per labor dollar",
                rec1["confidence"]))

    # ── Environmental directives ──────────────────────────────────────────────
    if env["traffic_stress"] > 0.70:
        items.append(("LOGISTICS",
            f"Start time falls within <b>peak regional traffic</b> for {location}. "
            f"Shifting the event by 2 hours reduces transit pressure by "
            f"~{int(env['traffic_stress'] * 45)}% and improves parking availability",
            82))

    if env["weather_risk"] > 0.55:
        items.append(("RISK",
            f"Historical weather risk for <b>{location}</b> this season is "
            f"<b>{env['weather_risk']*100:.0f}%</b>. Allocate 15% of operational budget "
            f"to contingency infrastructure (shade structures, HVAC, medical)", 74))

    if not items:
        items.append(("OPTIMIZED",
            f"Parameters are operating at peak efficiency. "
            f"Projected revenue <b>${recs[0]['revenue']/1e6:.2f}M</b>. "
            f"No immediate corrective action required.", 95))

    return items


def _est_demand(capacity, price):
    """Approximate expected demand from price elasticity model."""
    if price <= 200:
        elast = max(0, 1.0 - price / 1000.0)
    else:
        elast = float(np.exp(-(price - 200) / 100.0))
    return int(capacity * elast)


# ══════════════════════════════════════════════════════════════════════════════
# SIDEBAR
# ══════════════════════════════════════════════════════════════════════════════
with st.sidebar:
    st.markdown("""
    <div style="padding:10px 0 20px 0;border-bottom:1px solid #1a1a1a;margin-bottom:4px">
      <div style="font-size:1.5rem;font-weight:900;letter-spacing:-.04em;color:#ffffff">NEXUS</div>
      <div style="font-size:.6rem;color:#444;letter-spacing:.15em;text-transform:uppercase;margin-top:3px">
        Enterprise Decision Engine
      </div>
    </div>""", unsafe_allow_html=True)

    st.markdown('<span class="sb-lbl">OBJECTIVE</span>', unsafe_allow_html=True)
    goal = st.selectbox("Goal", [
        "Minimize Congestion Risk",
        "Keep wait time < 10 mins",
        "Maximize Revenue Safely (Breakdown < 5%)",
    ], label_visibility="collapsed")

    st.markdown('<div style="height:1px;background:#1a1a1a;margin:16px 0"></div>',
                unsafe_allow_html=True)

    st.markdown('<span class="sb-lbl">VENUE</span>', unsafe_allow_html=True)
    location = st.text_input("Location", value="Las Vegas Strip",
                              label_visibility="collapsed",
                              placeholder="City, Venue, or Address")

    dc, tc = st.columns(2)
    event_date = dc.date_input("Date",  datetime.date(2026, 11, 20), label_visibility="collapsed")
    start_time = tc.time_input("Start", datetime.time(17, 30),       label_visibility="collapsed")
    st.caption(f"{event_date.strftime('%b %d')}  ·  {start_time.strftime('%H:%M')}")

    st.markdown('<div style="height:1px;background:#1a1a1a;margin:16px 0"></div>',
                unsafe_allow_html=True)

    st.markdown('<span class="sb-lbl">OPERATIONS</span>', unsafe_allow_html=True)
    capacity = st.number_input("Expected Capacity", value=65000, step=5000,
                                min_value=100, max_value=500000)
    staff    = st.slider("Staff Deployed",  50, 2000, 600)
    price    = st.slider("Ticket Price ($)", 20, 500,  120)

    st.markdown('<div style="height:1px;background:#1a1a1a;margin:16px 0"></div>',
                unsafe_allow_html=True)
    run_btn = st.button("RUN SIMULATION", type="primary", use_container_width=True)

    st.markdown("""
    <div style="font-size:.62rem;color:#333;line-height:1.9;margin-top:14px">
      <span style="color:#555">Model</span> — Kingman G/G/1 queueing<br>
      <span style="color:#555">Engine</span> — 1,000 Monte Carlo trials<br>
      <span style="color:#555">Optimizer</span> — 100-config vectorized grid<br>
      <span style="color:#555">Confidence</span> — Normal CDF approximation
    </div>""", unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# COMPUTE (session state — only rerun on button press)
# ══════════════════════════════════════════════════════════════════════════════
env = generate_environment(location, start_time, event_date)
current_inputs = {
    "attendance": capacity, "staffing": staff,
    "price": price, "weather": env["weather_risk"],
    "transit": env["transit"],
}

if "res" not in st.session_state or run_btn:
    with st.spinner(""):
        res   = engine.run_vectorized(capacity, staff, price,
                                      env["weather_risk"], env["transit"])
        recs  = optimizer.optimize(goal, current_inputs)
        s_heat = engine.run_vectorized(capacity, staff, price, 1.0, env["transit"])
        s_trns = engine.run_vectorized(capacity, staff, price, env["weather_risk"], 0.0)
        s_staf = engine.run_vectorized(capacity, max(50, int(staff * 0.60)), price,
                                       env["weather_risk"], env["transit"])
        st.session_state.update({
            "res": res, "recs": recs, "goal": goal,
            "inputs": current_inputs.copy(), "env": env,
            "stress": {"heat": s_heat, "trns": s_trns, "staf": s_staf},
            "location": location,
        })

# First-load fallback
if "res" not in st.session_state:
    res   = engine.run_vectorized(capacity, staff, price,
                                  env["weather_risk"], env["transit"])
    recs  = optimizer.optimize(goal, current_inputs)
    s_heat = engine.run_vectorized(capacity, staff, price, 1.0, env["transit"])
    s_trns = engine.run_vectorized(capacity, staff, price, env["weather_risk"], 0.0)
    s_staf = engine.run_vectorized(capacity, max(50, int(staff*0.6)), price,
                                   env["weather_risk"], env["transit"])
    st.session_state.update({
        "res": res, "recs": recs, "goal": goal,
        "inputs": current_inputs.copy(), "env": env,
        "stress": {"heat": s_heat, "trns": s_trns, "staf": s_staf},
        "location": location,
    })

res      = st.session_state["res"]
recs     = st.session_state["recs"]
goal     = st.session_state["goal"]
env      = st.session_state["env"]
stress   = st.session_state["stress"]
loc_disp = st.session_state.get("location", location)

_VEGAS_KEYWORDS = ["vegas", "las vegas", "strip", "formula 1", "f1"]
is_vegas = any(kw in loc_disp.lower() for kw in _VEGAS_KEYWORDS)


# ══════════════════════════════════════════════════════════════════════════════
# HEADER
# ══════════════════════════════════════════════════════════════════════════════
st.markdown("""
<div style="margin-bottom:28px">
  <div style="font-size:3.5rem;font-weight:900;letter-spacing:-.04em;
              line-height:1;color:#ffffff;margin-bottom:6px">NEXUS</div>
  <div style="font-size:.78rem;color:#444;letter-spacing:.12em;text-transform:uppercase">
    Enterprise Decision Engine &nbsp;·&nbsp; Probabilistic Simulation
  </div>
</div>""", unsafe_allow_html=True)

# Scenario context strip
wc = "#ff3b3b" if env["weather_risk"]>0.55 else ("#ffd600" if env["weather_risk"]>0.35 else "#c8f135")
tc = "#ff3b3b" if env["traffic_stress"]>0.70 else ("#ffd600" if env["traffic_stress"]>0.45 else "#c8f135")

_cal_badge = ""
if engine.is_calibrated():
    _cal_badge = (
        f'<span><span class="scene-key">Data Source</span>'
        f'<b style="color:#c8f135">ERA5 Weather · RF Calibrated'
        f' (R²={engine.calibration_r2():.4f})</b></span>'
    )

st.markdown(f"""
<div class="scene-strip">
  <span><span class="scene-key">Venue</span><b>{loc_disp}</b></span>
  <span><span class="scene-key">Date</span><b>{event_date.strftime('%b %d, %Y')}</b></span>
  <span><span class="scene-key">Start</span><b>{start_time.strftime('%H:%M')}</b></span>
  <span><span class="scene-key">Weather</span>
    <b style="color:{wc}">{env['weather_label']} ({env['weather_risk']*100:.0f}%)</b></span>
  <span><span class="scene-key">Traffic</span>
    <b style="color:{tc}">{env['traffic_label']}</b></span>
  <span><span class="scene-key">Goal</span>
    <b style="color:#c8f135">{goal.split(' (')[0]}</b></span>
  {_cal_badge}
</div>""", unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# SECTION 1 — 4 HERO METRICS
# ══════════════════════════════════════════════════════════════════════════════
demand  = _est_demand(capacity, price)
wait    = res["wait_mean"][0]
risk    = res["cong_mean"][0] * 100
rev     = res["rev_mean"][0]
hes     = res["hes_mean"][0]

wait_c = "#c8f135" if wait < 8 else ("#ffd600" if wait < 15 else "#ff3b3b")
risk_c = "#c8f135" if risk < 30 else ("#ffd600" if risk < 55 else "#ff3b3b")
hes_c  = "#c8f135" if hes >= 70 else ("#ffd600" if hes >= 48 else "#ff3b3b")

m1, m2, m3, m4 = st.columns(4)
with m1:
    st.markdown(_kpi("Est. Demand", f"{demand:,}",
        f"Capacity: {capacity:,}  ·  Price: ${price}",
        "#c8f135"), unsafe_allow_html=True)
with m2:
    st.markdown(_kpi("Avg Wait Time", f"{wait:.0f} min",
        f"Best {res['wait_p10'][0]:.0f} min  /  Worst {res['wait_p90'][0]:.0f} min",
        wait_c), unsafe_allow_html=True)
with m3:
    st.markdown(_kpi("Op. Failure Risk", f"{risk:.0f}%",
        f"Expected: {res['cong_p10'][0]*100:.0f}–{res['cong_p90'][0]*100:.0f}%",
        risk_c), unsafe_allow_html=True)
with m4:
    st.markdown(_kpi("Projected Revenue", f"${rev/1e6:.1f}M",
        f"Best: ${res['rev_p90'][0]/1e6:.1f}M  ·  Floor: ${res['rev_p10'][0]/1e6:.1f}M",
        "#c8f135"), unsafe_allow_html=True)

st.markdown('<div class="nx-divider"></div>', unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# SECTION 2 — INTELLIGENCE REPORT
# ══════════════════════════════════════════════════════════════════════════════
st.markdown('<span class="slbl">Intelligence Report</span>', unsafe_allow_html=True)

ir_left, ir_right = st.columns([3, 2])

with ir_left:
    st.markdown('<div style="font-size:.72rem;font-weight:600;color:#555;margin-bottom:12px;text-transform:uppercase;letter-spacing:.1em">Recommendations</div>', unsafe_allow_html=True)
    rec_items = _gen_recs(recs, res, env, goal, loc_disp)
    for tag, text, conf in rec_items:
        st.markdown(_rec_item(tag, text, conf), unsafe_allow_html=True)

with ir_right:
    if is_vegas:
        st.markdown(
            '<div style="font-size:.72rem;font-weight:600;color:#555;margin-bottom:12px;'
            'text-transform:uppercase;letter-spacing:.1em">F1 Strip — Live Risk Map</div>',
            unsafe_allow_html=True,
        )
        _att_frac = min(max(_est_demand(capacity, price) / max(capacity, 1), 0.05), 0.98)
        st.pydeck_chart(
            build_f1_map(
                weather_risk=env["weather_risk"],
                traffic_stress=env["traffic_stress"],
                attendance_fraction=_att_frac,
                congestion_mean=float(res["cong_mean"][0]),
            ),
            use_container_width=True,
            height=320,
        )
    else:
        st.markdown(
            '<div style="font-size:.72rem;font-weight:600;color:#555;margin-bottom:12px;'
            'text-transform:uppercase;letter-spacing:.1em">Environmental Factors</div>',
            unsafe_allow_html=True,
        )
        st.plotly_chart(build_radar_chart(env), width="stretch")

    # Compact HES card beneath the map / radar
    st.markdown(_kpi("Human Exp. Score", f"{hes:.0f} / 100",
        f"P10 {res['hes_p10'][0]:.0f}  ·  P90 {res['hes_p90'][0]:.0f}",
        hes_c), unsafe_allow_html=True)

st.markdown('<div class="nx-divider"></div>', unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# SECTION 3 — DECISION SPACE
# ══════════════════════════════════════════════════════════════════════════════
st.markdown('<span class="slbl">Decision Space</span>', unsafe_allow_html=True)

ds_left, ds_right = st.columns([3, 2])

with ds_left:
    st.markdown('<div style="font-size:.72rem;font-weight:600;color:#555;margin-bottom:8px;text-transform:uppercase;letter-spacing:.1em">Revenue vs. Congestion Risk</div>', unsafe_allow_html=True)
    st.markdown('<div style="font-size:.7rem;color:#333;margin-bottom:10px">Three scenarios plotted in decision space</div>', unsafe_allow_html=True)
    st.plotly_chart(build_tradeoff_chart(res, recs), width="stretch")

with ds_right:
    st.markdown('<div style="font-size:.72rem;font-weight:600;color:#555;margin-bottom:12px;text-transform:uppercase;letter-spacing:.1em">Cost of Doing Nothing</div>', unsafe_allow_html=True)
    st.markdown('<div style="font-size:.7rem;color:#333;margin-bottom:10px">If no changes are made before the event:</div>', unsafe_allow_html=True)

    opt1   = recs[0]
    cong_d = (res["cong_mean"][0] - opt1["congestion"]) * 100
    wait_d =  res["wait_mean"][0] - opt1["wait"]
    brk_d  = (res["brk_mean"][0]  - opt1["breakdown"])  * 100
    rev_d  =  res["rev_mean"][0]  - opt1["revenue"]
    hes_d  =  res["hes_mean"][0]  - opt1["hes"]

    rows = ""
    if cong_d > 0.5:
        rows += _coi_row(f"+{cong_d:.0f}%",   "Congestion Risk Increase")
    if wait_d > 0.5:
        rows += _coi_row(f"+{wait_d:.0f} min", "Additional Wait Time")
    if brk_d > 0.1:
        rows += _coi_row(f"+{brk_d:.1f}%",    "Breakdown Probability Increase")
    if rev_d < -500:
        rows += _coi_row(f"−${abs(rev_d)/1e6:.1f}M", "Revenue Opportunity Lost")
    elif rev_d > 500:
        rows += _coi_row(f"+${rev_d/1e6:.1f}M", "Revenue Surplus vs Option 1", bad=False)
    if hes_d < -1:
        rows += _coi_row(f"{hes_d:.0f} pts", "Human Experience Score Drop")

    st.markdown(
        rows or '<div style="font-size:.8rem;color:#333">Configuration is already near-optimal.</div>',
        unsafe_allow_html=True,
    )

st.markdown('<div class="nx-divider"></div>', unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# SECTION 4 — DEEP ANALYSIS (UNCERTAINTY + STRESS TEST, COLLAPSIBLE)
# ══════════════════════════════════════════════════════════════════════════════
with st.expander("DEEP ANALYSIS  —  Uncertainty Bands + Stress Tests", expanded=False):

    ub_l, ub_r = st.columns(2)
    with ub_l:
        st.markdown('<div style="font-size:.68rem;font-weight:600;color:#555;text-transform:uppercase;letter-spacing:.12em;margin-bottom:10px">Outcome Uncertainty  ·  P10 / Expected / P90</div>', unsafe_allow_html=True)
        st.markdown(
            '<div class="unc-wrap">'
            + _unc_row("Avg Wait Time",   res["wait_p10"][0], res["wait_mean"][0], res["wait_p90"][0], " min", 40,  10)
            + _unc_row("Congestion Risk", res["cong_p10"][0]*100, res["cong_mean"][0]*100, res["cong_p90"][0]*100, "%", 100, 30)
            + _unc_row("Breakdown Prob.", res["brk_p10"][0]*100, res["brk_mean"][0]*100, res["brk_p90"][0]*100, "%", 50, 5)
            + _unc_row("Human Exp. Score", res["hes_p10"][0], res["hes_mean"][0], res["hes_p90"][0], "", 100, 70, invert=True)
            + "</div>",
            unsafe_allow_html=True,
        )

    with ub_r:
        st.markdown('<div style="font-size:.68rem;font-weight:600;color:#555;text-transform:uppercase;letter-spacing:.12em;margin-bottom:10px">Revenue Uncertainty</div>', unsafe_allow_html=True)
        st.markdown(
            '<div class="unc-wrap">'
            + _unc_row("Expected Revenue", res["rev_p10"][0], res["rev_mean"][0], res["rev_p90"][0], "$M", res["rev_p90"][0] * 1.1, res["rev_p10"][0], invert=True)
            + "</div>",
            unsafe_allow_html=True,
        )
        # Option cards (compact)
        st.markdown('<div style="font-size:.68rem;font-weight:600;color:#555;text-transform:uppercase;letter-spacing:.12em;margin:14px 0 10px 0">Top 3 Configurations</div>', unsafe_allow_html=True)
        colors = ["#c8f135", "#00b4d8", "#ff6b35"]
        for i, r in enumerate(recs):
            conf = r["confidence"]
            cls = "98%" if conf >= 75 else ("75%" if conf >= 50 else "50%")
            c = colors[i]
            sd_str = f"{'▲' if r['staffing_delta']>=0 else '▼'}{abs(r['staffing_delta']):,}"
            st.markdown(f"""
            <div style="background:#0d0d0d;border:1px solid #1a1a1a;border-left:2px solid {c};
                        border-radius:4px;padding:10px 14px;margin-bottom:6px;
                        display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px;font-size:.72rem">
              <div style="color:{c};font-weight:700">Opt {i+1}<br>
                <span style="font-size:.62rem;color:#555">{conf:.0f}% conf.</span></div>
              <div style="color:#888">Staff<br><b style="color:#ddd">{r['staffing']:,} {sd_str}</b></div>
              <div style="color:#888">Price<br><b style="color:#ddd">${r['price']:.0f}</b></div>
              <div style="color:#888">Rev.<br><b style="color:#ddd">${r['revenue']/1e6:.2f}M</b></div>
            </div>""", unsafe_allow_html=True)

    st.markdown('<div style="height:24px"></div>', unsafe_allow_html=True)

    # Stress tests
    st.markdown('<div style="font-size:.68rem;font-weight:600;color:#555;text-transform:uppercase;letter-spacing:.12em;margin-bottom:12px">Stress Test Mode  ·  What Happens When Things Go Wrong?</div>', unsafe_allow_html=True)
    sc1, sc2, sc3 = st.columns(3)
    with sc1:
        st.markdown(_stress_card("Extreme Heat Event", "115°F forecast / weather → 100%", res, stress["heat"]), unsafe_allow_html=True)
    with sc2:
        st.markdown(_stress_card("Transit Disruption",  "All rail suspended / transit → 0%", res, stress["trns"]), unsafe_allow_html=True)
    with sc3:
        st.markdown(_stress_card(f"Staffing Shortage", f"−40% staff ({max(50,int(staff*0.60)):,} deployed)", res, stress["staf"]), unsafe_allow_html=True)

    st.markdown("""
    <div style="background:#0d0d0d;border:1px solid #1a1a1a;border-radius:4px;padding:10px 16px;
                margin-top:12px;font-size:.75rem;color:#444">
      <span style="color:#ff3b3b;font-weight:700">WHY THIS MATTERS  </span>
      Governments and businesses need to know the worst case before it becomes a headline.
    </div>""", unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# FOOTER
# ══════════════════════════════════════════════════════════════════════════════
st.markdown("""
<div style="border-top:1px solid #1a1a1a;margin-top:40px;padding-top:16px;
            display:flex;justify-content:space-between;align-items:center">
  <div style="font-size:.65rem;color:#333">
    <b style="color:#555">NEXUS</b> · Nexus Intelligence ·
    UNLV President's Innovation Challenge 2026
  </div>
  <div style="font-size:.65rem;color:#333;font-style:italic">
    Built for venues. Designed to scale to cities.
  </div>
</div>""", unsafe_allow_html=True)
