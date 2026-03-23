import datetime
import math
import numpy as np
import streamlit as st

from simulation.engine      import MonteCarloEngine
from simulation.environment import generate_environment
from optimization.optimizer import VectorizedOptimizer
from visualization.plots    import build_tradeoff_chart, build_radar_chart
from visualization.map      import build_f1_map, build_city_map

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
# CSS — COMMAND CENTER / "NIKE MEETS PALANTIR"
# ══════════════════════════════════════════════════════════════════════════════
st.markdown("""
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap');

/* ── Base ──────────────────────────────────────────────────────────────────── */
html, body, [class*="css"], .stApp {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif !important;
    background-color: #080808 !important;
    color: #e8e8e8 !important;
}
.block-container { padding-top: 1.8rem !important; padding-bottom: 3rem !important; max-width: 100% !important; }
#MainMenu  { visibility: hidden; }
footer     { visibility: hidden; }
header     { visibility: hidden; }

/* ── Sidebar ────────────────────────────────────────────────────────────────── */
section[data-testid="stSidebar"] {
    background-color: #0a0a0a !important;
    border-right: 1px solid #181818 !important;
}
section[data-testid="stSidebar"] .block-container {
    padding-top: 1.6rem !important;
}

/* ── Scrollbar ──────────────────────────────────────────────────────────────── */
::-webkit-scrollbar { width: 4px; }
::-webkit-scrollbar-track { background: #0a0a0a; }
::-webkit-scrollbar-thumb { background: #222; border-radius: 2px; }

/* ── Animations ──────────────────────────────────────────────────────────────── */
@keyframes nx-reveal {
    from { opacity: 0; transform: translateY(18px); }
    to   { opacity: 1; transform: translateY(0); }
}
@keyframes nx-pulse {
    0%, 100% { opacity: 1; }
    50%       { opacity: 0.3; }
}
@keyframes nx-glow-in {
    from { box-shadow: none; opacity: 0.6; }
    to   { box-shadow: 0 0 32px rgba(200,241,53,0.12); opacity: 1; }
}
.nx-reveal { animation: nx-reveal 0.55s ease-out forwards; }
.nx-reveal-2 { animation: nx-reveal 0.55s 0.1s ease-out forwards; opacity: 0; }
.nx-reveal-3 { animation: nx-reveal 0.55s 0.2s ease-out forwards; opacity: 0; }
.nx-reveal-4 { animation: nx-reveal 0.55s 0.3s ease-out forwards; opacity: 0; }

/* ── Header ─────────────────────────────────────────────────────────────────── */
.nx-header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding-bottom: 18px;
    border-bottom: 1px solid #141414;
    margin-bottom: 18px;
}
.nx-wordmark {
    font-size: 2.2rem;
    font-weight: 900;
    letter-spacing: -.05em;
    color: #ffffff;
    line-height: 1;
}
.nx-sub {
    font-size: .62rem;
    letter-spacing: .18em;
    text-transform: uppercase;
    color: #333;
    margin-left: 14px;
}
.nx-pills {
    display: flex;
    gap: 8px;
    align-items: center;
}
.pill {
    font-size: .58rem;
    font-weight: 700;
    letter-spacing: .12em;
    text-transform: uppercase;
    padding: 3px 10px;
    border-radius: 12px;
    border: 1px solid;
}
.pill-green  { border-color: #c8f135; color: #c8f135; background: rgba(200,241,53,0.06); }
.pill-dim    { border-color: #222; color: #444; }
.pill-live   { border-color: #00e676; color: #00e676; background: rgba(0,230,118,0.06); }
.live-dot {
    display: inline-block;
    width: 6px; height: 6px;
    background: #00e676;
    border-radius: 50%;
    margin-right: 5px;
    animation: nx-pulse 1.8s ease-in-out infinite;
}

/* ── Map caption bar ──────────────────────────────────────────────────────── */
.map-caption {
    background: #0a0a0a;
    border: 1px solid #141414;
    border-top: none;
    padding: 8px 18px;
    display: flex;
    gap: 28px;
    font-size: .65rem;
    align-items: center;
    flex-wrap: wrap;
}
.mc-key   { color: #333; text-transform: uppercase; letter-spacing: .1em; margin-right: 5px; font-size: .58rem; }
.mc-ready {
    font-size: .72rem;
    color: #333;
    letter-spacing: .08em;
    padding: 14px 0 4px 0;
    text-align: center;
}

/* ── Divider / Section break ─────────────────────────────────────────────── */
.nx-divider { height: 1px; background: #141414; margin: 28px 0; }
.nx-section-break {
    display: flex;
    align-items: center;
    gap: 16px;
    margin: 32px 0 24px 0;
}
.nx-section-line { flex: 1; height: 1px; background: #141414; }
.nx-section-tag  {
    font-size: .58rem;
    font-weight: 700;
    letter-spacing: .2em;
    text-transform: uppercase;
    color: #c8f135;
    white-space: nowrap;
}

/* ── KPI Cards ───────────────────────────────────────────────────────────── */
.kpi {
    background: #0d0d0d;
    border: 1px solid #181818;
    border-radius: 4px;
    padding: 22px 20px 18px 20px;
    position: relative;
    overflow: hidden;
    transition: border-color 0.3s;
}
.kpi:hover { border-color: #282828; }
.kpi-bar {
    position: absolute; top: 0; left: 0; right: 0; height: 2px;
    background: linear-gradient(90deg, currentColor 0%, transparent 100%) !important;
}
.kpi-lbl { font-size: .58rem; font-weight: 700; letter-spacing: .18em; text-transform: uppercase; color: #444; margin-bottom: 10px; }
.kpi-num { font-size: 2.8rem; font-weight: 900; line-height: 1; margin-bottom: 6px; letter-spacing: -.03em; }
.kpi-sub { font-size: .68rem; color: #2e2e2e; }

/* ── Recommendation items ────────────────────────────────────────────────── */
@keyframes nx-rec-pulse {
    0%, 100% { box-shadow: 0 0 0px rgba(200,241,53,0); }
    50%       { box-shadow: 0 0 18px rgba(200,241,53,0.18); }
}
.rec-item {
    border-left: 2px solid;
    padding: 14px 18px;
    background: #0a0a0a;
    margin-bottom: 8px;
    border-radius: 0 4px 4px 0;
}
.rec-item-top {
    animation: nx-rec-pulse 3s ease-in-out infinite;
}
.rec-badge {
    font-size: .56rem;
    font-weight: 800;
    letter-spacing: .12em;
    padding: 2px 8px;
    border-radius: 2px;
    display: inline-block;
    margin-bottom: 8px;
    text-transform: uppercase;
}
.rec-text { font-size: .84rem; color: #888; line-height: 1.75; }
.rec-conf { font-size: .65rem; color: #333; margin-top: 8px; }

/* ── Cost of Inaction rows ───────────────────────────────────────────────── */
.coi-row {
    background: #0a0a0a;
    border: 1px solid #181818;
    border-radius: 4px;
    padding: 12px 18px;
    margin-bottom: 6px;
    display: flex;
    align-items: center;
    gap: 14px;
}
.coi-val { font-size: 1.2rem; font-weight: 800; min-width: 80px; }
.coi-lbl { font-size: .72rem; color: #444; }

/* ── Uncertainty bars ────────────────────────────────────────────────────── */
.unc-wrap   { background: #0d0d0d; border: 1px solid #181818; border-radius: 4px; padding: 18px 22px; }
.unc-track  { background: #080808; border-radius: 3px; height: 5px; position: relative; margin: 5px 0 8px; }
.unc-fill   { position: absolute; height: 5px; border-radius: 3px; background: linear-gradient(90deg, #1a2a3a, #2a4a7a); }
.unc-needle { position: absolute; top: -5px; width: 2px; height: 15px; border-radius: 1px; transform: translateX(-50%); }
.unc-ends   { display: flex; justify-content: space-between; font-size: .6rem; color: #2a2a2a; }

/* ── Stress cards ────────────────────────────────────────────────────────── */
.stress-card { background: #0d0d0d; border: 1px solid #181818; border-radius: 4px; padding: 18px 20px; }
.stress-tag { font-size: .56rem; font-weight: 800; text-transform: uppercase; letter-spacing: .12em; background: #ff3b3b; color: white; padding: 2px 8px; border-radius: 2px; display: inline-block; margin-bottom: 10px; }
.stress-title { font-size: .88rem; font-weight: 700; color: #fff; margin-bottom: 2px; }
.stress-sub   { font-size: .66rem; color: #333; margin-bottom: 14px; }
.stress-row   { margin-bottom: 12px; }
.stress-lbl   { font-size: .56rem; text-transform: uppercase; letter-spacing: .1em; color: #333; margin-bottom: 3px; }
.stress-vals  { display: flex; align-items: center; gap: 10px; }
.stress-base  { font-size: 1.1rem; font-weight: 700; color: #c8f135; }
.stress-arrow { color: #222; font-size: .8rem; }
.stress-hit   { font-size: 1.1rem; font-weight: 700; }

/* ── Sidebar labels ──────────────────────────────────────────────────────── */
.sb-lbl {
    font-size: .56rem; font-weight: 700; letter-spacing: .18em; text-transform: uppercase;
    color: #333; margin: 18px 0 5px; display: block;
}
.sb-divider { height: 1px; background: #141414; margin: 14px 0; }

/* ── Alert box (pre-run state) ───────────────────────────────────────────── */
.ready-box {
    border: 1px solid #181818;
    border-radius: 4px;
    background: #0a0a0a;
    padding: 24px 28px;
    text-align: center;
    margin: 16px 0;
}
.ready-title { font-size: 1rem; font-weight: 700; color: #fff; margin-bottom: 8px; letter-spacing: -.02em; }
.ready-sub   { font-size: .78rem; color: #333; line-height: 1.8; }
.ready-hint  { font-size: .65rem; color: #c8f135; margin-top: 14px; letter-spacing: .06em; }

/* ── Override Streamlit slider/button chrome ─────────────────────────────── */
div[data-testid="stSlider"] > div > div { color: #c8f135 !important; }
</style>
""", unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# MODULE INIT
# ══════════════════════════════════════════════════════════════════════════════
@st.cache_resource
def get_system():
    engine = MonteCarloEngine(n_simulations=1000, peak_hour_fraction=0.30)
    return engine, VectorizedOptimizer(engine)

engine, optimizer = get_system()

_VEGAS_KW = {"vegas", "strip", "f1", "formula", "lvgp", "lvms", "koval"}


# ══════════════════════════════════════════════════════════════════════════════
# HELPER FUNCTIONS
# ══════════════════════════════════════════════════════════════════════════════
def _is_vegas(loc: str) -> bool:
    words = loc.lower().split()
    return any(kw in words or kw in loc.lower() for kw in _VEGAS_KW)


def _est_demand(capacity, price):
    if price <= 200:
        elast = max(0.0, 1.0 - price / 1000.0)
    else:
        elast = float(np.exp(-(price - 200) / 100.0))
    return int(capacity * elast)


def _kpi(label, num_str, sub_str, accent="#c8f135", glow=False):
    gs = f"box-shadow:0 0 28px {accent}22;" if glow else ""
    return f"""
    <div class="kpi" style="{gs}">
      <div class="kpi-bar" style="background:{accent}"></div>
      <div class="kpi-lbl">{label}</div>
      <div class="kpi-num" style="color:{accent}">{num_str}</div>
      <div class="kpi-sub">{sub_str}</div>
    </div>"""


_BADGE = {
    "CRITICAL" : ("#ff3b3b", "rgba(255,59,59,0.07)"),
    "WARNING"  : ("#ff6b35", "rgba(255,107,53,0.07)"),
    "LOGISTICS": ("#00b4d8", "rgba(0,180,216,0.07)"),
    "RISK"     : ("#ffd600", "rgba(255,214,0,0.07)"),
    "REVENUE"  : ("#c8f135", "rgba(200,241,53,0.07)"),
    "EFFICIENCY": ("#00e676", "rgba(0,230,118,0.07)"),
    "OPTIMIZED": ("#555555", "rgba(85,85,85,0.07)"),
}


def _rec_item(tag, text, conf):
    color, bg = _BADGE.get(tag, ("#555", "rgba(85,85,85,0.07)"))
    return f"""
    <div class="rec-item" style="border-color:{color};background:{bg}">
      <div class="rec-badge" style="background:{color}22;color:{color}">{tag}</div>
      <div class="rec-text">{text}</div>
      <div class="rec-conf">{conf:.0f}% model confidence</div>
    </div>"""


def _unc_row(label, p10, mean, p90, suffix, scale_max, threshold, invert=False):
    good     = (mean >= threshold) if invert else (mean <= threshold)
    nc       = "#c8f135" if good else "#ff3b3b"
    span     = max(scale_max, 1e-9)
    p10_pct  = max(0.5, min(97, p10  / span * 100))
    mean_pct = max(1.0, min(97, mean / span * 100))
    p90_pct  = min(99.0,        p90  / span * 100)
    w_pct    = max(1.0, p90_pct - p10_pct)
    fmt = (lambda v: f"${v/1e6:.2f}M") if suffix == "$M" else (lambda v: f"{v:.1f}{suffix}")
    return f"""
    <div style="margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;margin-bottom:4px">
        <span style="font-size:.72rem;font-weight:600;color:#666">{label}</span>
        <span style="font-size:.8rem;font-weight:800;color:{nc}">{fmt(mean)}</span>
      </div>
      <div class="unc-track">
        <div class="unc-fill" style="left:{p10_pct:.1f}%;width:{w_pct:.1f}%"></div>
        <div class="unc-needle" style="left:{mean_pct:.1f}%;background:{nc}"></div>
      </div>
      <div class="unc-ends"><span>P10 {fmt(p10)}</span><span>P90 {fmt(p90)}</span></div>
    </div>"""


def _coi_row(val_str, label, bad=True):
    c = "#ff3b3b" if bad else "#c8f135"
    return f"""
    <div class="coi-row">
      <div class="coi-val" style="color:{c}">{val_str}</div>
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
            <div class="stress-arrow">&#8594;</div>
            <div class="stress-hit" style="color:{hc}">{fmt(sv)}</div>
          </div>
        </div>"""

    return (
        f'<div class="stress-card">'
        f'<div class="stress-tag">Stress Test</div>'
        f'<div class="stress-title">{title}</div>'
        f'<div class="stress-sub">{subtitle}</div>'
        + srow("Congestion Risk", bc, sc, lambda v: f"{v:.0f}%")
        + srow("Avg Wait Time",   bw, sw, lambda v: f"{v:.0f} min")
        + srow("Human Exp.",      bh, sh, lambda v: f"{v:.0f}/100", bad_up=False)
        + "</div>"
    )


def _gen_recs(recs, res, env, goal, location):
    items = []
    rec1  = recs[0]
    sd    = rec1["staffing_delta"]
    pd    = rec1["price_delta"]

    if goal == "Minimize Congestion Risk":
        cong_now = res["cong_mean"][0] * 100
        sev = "CRITICAL" if cong_now > 65 else "WARNING" if cong_now > 40 else "EFFICIENCY"
        if abs(sd) >= 5:
            verb = "Hire" if sd > 0 else "Reduce headcount by"
            items.append((sev,
                f"{verb} <b>{abs(sd):,} workers</b> — model projects congestion dropping from "
                f"{cong_now:.0f}% to {rec1['congestion']*100:.0f}%.", rec1["confidence"]))
        else:
            items.append((sev,
                f"Staffing is near-optimal. Deploy crowd-routing protocols to hold "
                f"congestion below {rec1['congestion']*100:.0f}%.", rec1["confidence"]))

    elif goal == "Keep wait time < 10 mins":
        wait_now = res["wait_mean"][0]
        sev = "CRITICAL" if wait_now > 20 else "WARNING" if wait_now > 10 else "EFFICIENCY"
        if abs(sd) >= 5:
            verb = "Hire" if sd > 0 else "Reduce staff by"
            items.append((sev,
                f"{verb} <b>{abs(sd):,} workers</b> — average wait drops from "
                f"{wait_now:.1f} min to {rec1['wait']:.1f} min.", rec1["confidence"]))
        else:
            items.append((sev,
                f"Process improvements can cut wait from {wait_now:.1f} to "
                f"{rec1['wait']:.1f} min without adding headcount.", rec1["confidence"]))

    else:  # Maximize Revenue Safely
        if abs(pd) >= 3:
            verb = "Increase" if pd > 0 else "Reduce"
            items.append(("REVENUE",
                f"{verb} ticket price to <b>${rec1['price']:.0f}</b> "
                f"({'+' if pd>0 else ''}{pd:.0f}) — projected revenue "
                f"<b>${rec1['revenue']/1e6:.2f}M</b> with breakdown risk at "
                f"{rec1['breakdown']*100:.1f}%.", rec1["confidence"]))
        if abs(sd) >= 5:
            verb = "Hire" if sd > 0 else "Reduce headcount by"
            items.append(("EFFICIENCY",
                f"{verb} <b>{abs(sd):,} workers</b> to maximise revenue per labour dollar.",
                rec1["confidence"]))

    if env["traffic_stress"] > 0.70:
        items.append(("LOGISTICS",
            f"Event start falls within <b>peak regional traffic</b> for {location}. "
            f"A 2-hour shift in start time reduces transit pressure by "
            f"~{int(env['traffic_stress']*45)}%.",
            82))

    if env["weather_risk"] > 0.55:
        items.append(("RISK",
            f"Historical weather risk for <b>{location}</b> this season: "
            f"<b>{env['weather_risk']*100:.0f}%</b>. Allocate 15% of operational budget "
            f"to contingency infrastructure (cooling, medical, emergency egress).",
            74))

    if not items:
        items.append(("OPTIMIZED",
            f"Parameters are at peak efficiency. Projected revenue "
            f"<b>${recs[0]['revenue']/1e6:.2f}M</b>. No corrective action required.",
            95))

    return items


# ══════════════════════════════════════════════════════════════════════════════
# SIDEBAR
# ══════════════════════════════════════════════════════════════════════════════
with st.sidebar:
    st.markdown("""
    <div style="padding:0 0 18px;border-bottom:1px solid #141414;margin-bottom:4px">
      <div style="font-size:1.5rem;font-weight:900;letter-spacing:-.05em;color:#fff">NEXUS</div>
      <div style="font-size:.58rem;color:#333;letter-spacing:.15em;text-transform:uppercase;margin-top:2px">
        Enterprise Decision Engine
      </div>
    </div>""", unsafe_allow_html=True)

    st.markdown('<span class="sb-lbl">Objective</span>', unsafe_allow_html=True)
    goal = st.selectbox("Goal", [
        "Minimize Congestion Risk",
        "Keep wait time < 10 mins",
        "Maximize Revenue Safely (Breakdown < 5%)",
    ], label_visibility="collapsed")

    st.markdown('<div class="sb-divider"></div>', unsafe_allow_html=True)
    st.markdown('<span class="sb-lbl">Venue</span>', unsafe_allow_html=True)
    location = st.text_input("Location", value="Las Vegas Strip",
                             label_visibility="collapsed",
                             placeholder="City, Venue, or Address")

    dc, tc = st.columns(2)
    event_date = dc.date_input("Date",  datetime.date(2026, 11, 21), label_visibility="collapsed")
    start_time = tc.time_input("Start", datetime.time(17, 30),       label_visibility="collapsed")
    st.caption(f"{event_date.strftime('%b %d, %Y')}  ·  {start_time.strftime('%H:%M')}")

    st.markdown('<div class="sb-divider"></div>', unsafe_allow_html=True)
    st.markdown('<span class="sb-lbl">Operations</span>', unsafe_allow_html=True)
    capacity = st.number_input("Expected Capacity", value=65000, step=5000,
                               min_value=100, max_value=500000)
    staff    = st.slider("Staff Deployed",   100, 3000, 600, step=50)
    price    = st.slider("Ticket Price ($)",  20,  500, 120)

    st.markdown('<div class="sb-divider"></div>', unsafe_allow_html=True)
    run_btn = st.button("RUN SIMULATION", type="primary", use_container_width=True)

    if engine.is_calibrated():
        st.markdown(
            f'<div style="font-size:.6rem;color:#2a2a2a;margin-top:10px;line-height:1.9">'
            f'<span style="color:#3a3a3a">Model</span> &nbsp; Kingman G/G/1 queueing<br>'
            f'<span style="color:#3a3a3a">Engine</span> &nbsp; 1,000 Monte Carlo trials<br>'
            f'<span style="color:#3a3a3a">Data</span> &nbsp;&nbsp;&nbsp; Open-Meteo ERA5 archive<br>'
            f'<span style="color:#3a3a3a">R²</span> &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; '
            f'<span style="color:#c8f135">{engine.calibration_r2():.4f}</span></div>',
            unsafe_allow_html=True,
        )


# ══════════════════════════════════════════════════════════════════════════════
# ENVIRONMENT (always live — drives map preview)
# ══════════════════════════════════════════════════════════════════════════════
env = generate_environment(location, start_time, event_date)
loc_disp = location.strip() or "Unknown Location"
vegas    = _is_vegas(loc_disp)

# Live demand/utilization preview (no simulation needed)
_demand_preview  = _est_demand(capacity, price)
_util_preview    = min(0.97, _demand_preview * engine.phf / max(staff * 45 * (1 - env["traffic_stress"] * engine.w_trans), 1))


# ══════════════════════════════════════════════════════════════════════════════
# SIMULATION (session state — only recomputes on button press)
# ══════════════════════════════════════════════════════════════════════════════
_inputs = {
    "attendance": capacity, "staffing": staff,
    "price": price, "weather": env["weather_risk"], "transit": env["transit"],
}

if run_btn:
    with st.spinner("Running 1,000 Monte Carlo trials — ERA5-calibrated engine..."):
        res    = engine.run_vectorized(capacity, staff, price, env["weather_risk"], env["transit"])
        recs   = optimizer.optimize(goal, _inputs)
        s_heat = engine.run_vectorized(capacity, staff, price, 1.0, env["transit"])
        s_trns = engine.run_vectorized(capacity, staff, price, env["weather_risk"], 0.0)
        s_staf = engine.run_vectorized(capacity, max(100, int(staff * 0.60)), price,
                                      env["weather_risk"], env["transit"])
        st.session_state.update({
            "res": res, "recs": recs, "goal": goal,
            "inputs": _inputs.copy(), "env": env,
            "stress": {"heat": s_heat, "trns": s_trns, "staf": s_staf},
            "location": loc_disp, "capacity": capacity, "staff": staff, "price": price,
        })

_has_results = "res" in st.session_state

if _has_results:
    res    = st.session_state["res"]
    recs   = st.session_state["recs"]
    goal   = st.session_state["goal"]
    env_s  = st.session_state["env"]      # env at simulation time
    stress = st.session_state["stress"]
    _cong  = float(res["cong_mean"][0])
else:
    env_s  = env
    _cong  = _util_preview * 0.85


# ══════════════════════════════════════════════════════════════════════════════
# HEADER
# ══════════════════════════════════════════════════════════════════════════════
_cal_pill  = f'<span class="pill pill-green">Calibrated R²={engine.calibration_r2():.4f}</span>' if engine.is_calibrated() else '<span class="pill pill-dim">Uncalibrated</span>'
_live_pill = '<span class="pill pill-live"><span class="live-dot"></span>Map Live</span>'
_sim_pill  = '<span class="pill pill-green">Analysis Ready</span>' if _has_results else '<span class="pill pill-dim">Awaiting Run</span>'

st.markdown(f"""
<div class="nx-header">
  <div style="display:flex;align-items:baseline;gap:0">
    <div class="nx-wordmark">NEXUS</div>
    <div class="nx-sub">Enterprise Decision Engine</div>
  </div>
  <div class="nx-pills">
    {_live_pill}
    {_cal_pill}
    {_sim_pill}
  </div>
</div>""", unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# HERO MAP — always rendered, live preview before simulation
# ══════════════════════════════════════════════════════════════════════════════
_att_frac = min(0.98, _demand_preview * engine.phf / max(capacity * engine.phf, 1))

if vegas:
    _deck = build_f1_map(
        weather_risk       = env["weather_risk"],
        traffic_stress     = env["traffic_stress"],
        attendance_fraction= _att_frac,
        congestion_mean    = _cong,
    )
else:
    _deck = build_city_map(
        lat                = env["lat"],
        lon                = env["lon"],
        weather_risk       = env["weather_risk"],
        traffic_stress     = env["traffic_stress"],
        attendance_fraction= _att_frac,
        congestion_mean    = _cong,
        location_name      = loc_disp,
    )

st.pydeck_chart(_deck, width="stretch", height=500)

# Map caption strip
wc = "#ff3b3b" if env["weather_risk"]>0.55 else ("#ffd600" if env["weather_risk"]>0.35 else "#c8f135")
tc = "#ff3b3b" if env["traffic_stress"]>0.70 else ("#ffd600" if env["traffic_stress"]>0.45 else "#c8f135")

st.markdown(f"""
<div class="map-caption">
  <span><span class="mc-key">Venue</span><b>{loc_disp}</b></span>
  <span><span class="mc-key">Date</span><b>{event_date.strftime('%b %d, %Y')}</b></span>
  <span><span class="mc-key">Start</span><b>{start_time.strftime('%H:%M')}</b></span>
  <span><span class="mc-key">Weather</span><b style="color:{wc}">{env['weather_label']}</b></span>
  <span><span class="mc-key">Traffic</span><b style="color:{tc}">{env['traffic_label']}</b></span>
  <span><span class="mc-key">Peak Load</span><b style="color:#c8f135">{_util_preview*100:.0f}% utilisation</b></span>
  <span style="margin-left:auto;font-size:.58rem;color:#222">
    {"F1 Strip Circuit · 12 telemetry nodes" if vegas else f"City risk model · {loc_disp}"}
  </span>
</div>""", unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# PRE-RUN STATE — show instructions and stop
# ══════════════════════════════════════════════════════════════════════════════
if not _has_results:
    st.markdown("""
    <div class="ready-box" style="margin-top:20px">
      <div class="ready-title">Ready to Simulate</div>
      <div class="ready-sub">
        Set your parameters in the sidebar — the map updates live.<br>
        Press <b>RUN SIMULATION</b> to run 1,000 calibrated Monte Carlo trials.
      </div>
      <div class="ready-hint">COLUMNS SCALE WITH ATTENDANCE · COLOR = CONGESTION RISK</div>
    </div>""", unsafe_allow_html=True)

    # Footer
    st.markdown("""
    <div style="border-top:1px solid #141414;margin-top:40px;padding-top:14px;
                display:flex;justify-content:space-between;align-items:center">
      <div style="font-size:.62rem;color:#222">
        <b style="color:#333">NEXUS</b> · Nexus Intelligence · UNLV President's Innovation Challenge 2026
      </div>
      <div style="font-size:.62rem;color:#222;font-style:italic">
        Built for venues. Designed to scale to cities.
      </div>
    </div>""", unsafe_allow_html=True)
    st.stop()


# ══════════════════════════════════════════════════════════════════════════════
# ANALYSIS ACTIVE — section break (post-run only)
# ══════════════════════════════════════════════════════════════════════════════
st.markdown("""
<div class="nx-section-break nx-reveal">
  <div class="nx-section-line"></div>
  <div class="nx-section-tag">&#9632; Analysis Complete</div>
  <div class="nx-section-line"></div>
</div>""", unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# SECTION 1 — HERO KPI METRICS
# ══════════════════════════════════════════════════════════════════════════════
demand = _est_demand(st.session_state["capacity"], st.session_state["price"])
wait   = res["wait_mean"][0]
risk   = res["cong_mean"][0] * 100
rev    = res["rev_mean"][0]
hes    = res["hes_mean"][0]

wait_c = "#c8f135" if wait < 8  else ("#ffd600" if wait < 18 else "#ff3b3b")
risk_c = "#c8f135" if risk < 35 else ("#ffd600" if risk < 60 else "#ff3b3b")
hes_c  = "#c8f135" if hes >= 70 else ("#ffd600" if hes >= 48 else "#ff3b3b")

m1, m2, m3, m4 = st.columns(4)
with m1:
    st.markdown(
        '<div class="nx-reveal">' +
        _kpi("Est. Peak Demand", f"{int(demand*engine.phf):,}/hr",
             f"Total: {demand:,} · Capacity: {capacity:,}") +
        '</div>', unsafe_allow_html=True)
with m2:
    st.markdown(
        '<div class="nx-reveal-2">' +
        _kpi("Avg Wait Time", f"{wait:.0f} min",
             f"Best {res['wait_p10'][0]:.0f} min  ·  Worst {res['wait_p90'][0]:.0f} min",
             wait_c, glow=(wait > 18)) +
        '</div>', unsafe_allow_html=True)
with m3:
    st.markdown(
        '<div class="nx-reveal-3">' +
        _kpi("Op. Failure Risk", f"{risk:.0f}%",
             f"Range: {res['cong_p10'][0]*100:.0f}–{res['cong_p90'][0]*100:.0f}%",
             risk_c, glow=(risk > 60)) +
        '</div>', unsafe_allow_html=True)
with m4:
    st.markdown(
        '<div class="nx-reveal-4">' +
        _kpi("Projected Revenue", f"${rev/1e6:.1f}M",
             f"Floor: ${res['rev_p10'][0]/1e6:.1f}M  ·  Ceiling: ${res['rev_p90'][0]/1e6:.1f}M") +
        '</div>', unsafe_allow_html=True)

st.markdown('<div class="nx-divider"></div>', unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# SECTION 2 — INTELLIGENCE REPORT
# ══════════════════════════════════════════════════════════════════════════════
st.markdown("""
<div class="nx-section-break nx-reveal">
  <div class="nx-section-line"></div>
  <div class="nx-section-tag">Intelligence Report</div>
  <div class="nx-section-line"></div>
</div>""", unsafe_allow_html=True)

ir_l, ir_r = st.columns([3, 2])

with ir_l:
    st.markdown(
        '<div style="font-size:.65rem;font-weight:700;color:#333;margin-bottom:12px;'
        'text-transform:uppercase;letter-spacing:.12em">Prescriptive Recommendations</div>',
        unsafe_allow_html=True)
    rec_items = _gen_recs(recs, res, env_s, goal, loc_disp)
    html_recs = ""
    for idx, (t, txt, c) in enumerate(rec_items):
        extra_class = "rec-item-top" if idx == 0 else ""
        color, bg = _BADGE.get(t, ("#555", "rgba(85,85,85,0.07)"))
        html_recs += f"""
        <div class="rec-item {extra_class}" style="border-color:{color};background:{bg}">
          <div class="rec-badge" style="background:{color}22;color:{color}">{t}</div>
          <div class="rec-text">{txt}</div>
          <div class="rec-conf">{c:.0f}% model confidence</div>
        </div>"""
    st.markdown(f'<div class="nx-reveal">{html_recs}</div>', unsafe_allow_html=True)

with ir_r:
    st.markdown(
        '<div style="font-size:.65rem;font-weight:700;color:#333;margin-bottom:12px;'
        'text-transform:uppercase;letter-spacing:.12em">Environmental Factors</div>',
        unsafe_allow_html=True)
    st.plotly_chart(build_radar_chart(env_s), width="stretch")
    st.markdown(_kpi("Human Exp. Score", f"{hes:.0f} / 100",
        f"P10 {res['hes_p10'][0]:.0f}  ·  P90 {res['hes_p90'][0]:.0f}", hes_c),
        unsafe_allow_html=True)

st.markdown('<div class="nx-divider"></div>', unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# SECTION 3 — DECISION SPACE
# ══════════════════════════════════════════════════════════════════════════════
st.markdown("""
<div class="nx-section-break nx-reveal">
  <div class="nx-section-line"></div>
  <div class="nx-section-tag">Decision Space</div>
  <div class="nx-section-line"></div>
</div>""", unsafe_allow_html=True)

ds_l, ds_r = st.columns([3, 2])

with ds_l:
    st.markdown(
        '<div style="font-size:.65rem;font-weight:700;color:#333;margin-bottom:8px;'
        'text-transform:uppercase;letter-spacing:.12em">Revenue vs. Congestion Risk</div>',
        unsafe_allow_html=True)
    st.markdown(
        '<div style="font-size:.68rem;color:#222;margin-bottom:10px">'
        'Three scenarios plotted across the decision space</div>',
        unsafe_allow_html=True)
    st.plotly_chart(build_tradeoff_chart(res, recs), width="stretch")

with ds_r:
    st.markdown(
        '<div style="font-size:.65rem;font-weight:700;color:#333;margin-bottom:12px;'
        'text-transform:uppercase;letter-spacing:.12em">Cost of Doing Nothing</div>',
        unsafe_allow_html=True)
    st.markdown(
        '<div style="font-size:.68rem;color:#222;margin-bottom:10px">'
        'Delta between current config and best option:</div>',
        unsafe_allow_html=True)

    opt1   = recs[0]
    cong_d = (res["cong_mean"][0] - opt1["congestion"]) * 100
    wait_d =  res["wait_mean"][0] - opt1["wait"]
    brk_d  = (res["brk_mean"][0]  - opt1["breakdown"])  * 100
    rev_d  =  res["rev_mean"][0]  - opt1["revenue"]
    hes_d  =  res["hes_mean"][0]  - opt1["hes"]

    coi_rows = ""
    if cong_d > 0.5:
        coi_rows += _coi_row(f"+{cong_d:.0f}%", "Congestion Risk Increase")
    if wait_d > 0.5:
        coi_rows += _coi_row(f"+{wait_d:.0f} min", "Additional Wait Time")
    if brk_d > 0.1:
        coi_rows += _coi_row(f"+{brk_d:.1f}%", "Breakdown Probability Increase")
    if rev_d < -500:
        coi_rows += _coi_row(f"−${abs(rev_d)/1e6:.2f}M", "Revenue Opportunity Lost")
    elif rev_d > 500:
        coi_rows += _coi_row(f"+${rev_d/1e6:.2f}M", "Revenue Surplus vs Option 1", bad=False)
    if hes_d < -1:
        coi_rows += _coi_row(f"{hes_d:.0f} pts", "Human Experience Score Drop")

    st.markdown(
        coi_rows or '<div style="font-size:.78rem;color:#222">Configuration is already near-optimal.</div>',
        unsafe_allow_html=True)

st.markdown('<div class="nx-divider"></div>', unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# SECTION 4 — DEEP ANALYSIS (collapsible)
# ══════════════════════════════════════════════════════════════════════════════
with st.expander("DEEP ANALYSIS  —  Uncertainty Bands + Stress Tests", expanded=False):

    ub_l, ub_r = st.columns(2)

    with ub_l:
        st.markdown(
            '<div style="font-size:.62rem;font-weight:700;color:#333;text-transform:uppercase;'
            'letter-spacing:.12em;margin-bottom:10px">Outcome Uncertainty  ·  P10 / E[X] / P90</div>',
            unsafe_allow_html=True)
        st.markdown(
            '<div class="unc-wrap">'
            + _unc_row("Avg Wait Time",   res["wait_p10"][0],      res["wait_mean"][0],      res["wait_p90"][0],      " min", 45,  10)
            + _unc_row("Congestion Risk", res["cong_p10"][0]*100,  res["cong_mean"][0]*100,  res["cong_p90"][0]*100,  "%",   100, 30)
            + _unc_row("Breakdown Prob.", res["brk_p10"][0]*100,   res["brk_mean"][0]*100,   res["brk_p90"][0]*100,   "%",    50,  5)
            + _unc_row("Human Exp. Score",res["hes_p10"][0],       res["hes_mean"][0],       res["hes_p90"][0],       "",    100, 70, invert=True)
            + "</div>",
            unsafe_allow_html=True)

    with ub_r:
        st.markdown(
            '<div style="font-size:.62rem;font-weight:700;color:#333;text-transform:uppercase;'
            'letter-spacing:.12em;margin-bottom:10px">Revenue Uncertainty</div>',
            unsafe_allow_html=True)
        st.markdown(
            '<div class="unc-wrap">'
            + _unc_row("Expected Revenue", res["rev_p10"][0], res["rev_mean"][0], res["rev_p90"][0],
                       "$M", res["rev_p90"][0]*1.1, res["rev_p10"][0], invert=True)
            + "</div>",
            unsafe_allow_html=True)

        st.markdown(
            '<div style="font-size:.62rem;font-weight:700;color:#333;text-transform:uppercase;'
            'letter-spacing:.12em;margin:14px 0 10px">Top 3 Configurations</div>',
            unsafe_allow_html=True)
        colors = ["#c8f135", "#00b4d8", "#ff6b35"]
        for i, r in enumerate(recs):
            c = colors[i]
            sd_str = f"{'+ ' if r['staffing_delta']>=0 else '- '}{abs(r['staffing_delta']):,}"
            st.markdown(f"""
            <div style="background:#080808;border:1px solid #141414;border-left:2px solid {c};
                        border-radius:4px;padding:10px 14px;margin-bottom:6px;
                        display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px;font-size:.72rem">
              <div style="color:{c};font-weight:700">Opt {i+1}
                <div style="font-size:.58rem;color:#333;margin-top:2px">{r['confidence']:.0f}% conf.</div></div>
              <div style="color:#444">Staff<br><b style="color:#ccc">{r['staffing']:,}</b>
                <span style="color:{c};font-size:.65rem"> {sd_str}</span></div>
              <div style="color:#444">Price<br><b style="color:#ccc">${r['price']:.0f}</b></div>
              <div style="color:#444">Revenue<br><b style="color:#ccc">${r['revenue']/1e6:.2f}M</b></div>
            </div>""", unsafe_allow_html=True)

    st.markdown('<div style="height:24px"></div>', unsafe_allow_html=True)

    st.markdown(
        '<div style="font-size:.62rem;font-weight:700;color:#333;text-transform:uppercase;'
        'letter-spacing:.12em;margin-bottom:12px">Stress Test Mode  ·  Worst-Case Scenarios</div>',
        unsafe_allow_html=True)

    sc1, sc2, sc3 = st.columns(3)
    with sc1:
        st.markdown(_stress_card("Extreme Heat Event", "115°F / weather risk = 100%",
                                 res, stress["heat"]), unsafe_allow_html=True)
    with sc2:
        st.markdown(_stress_card("Transit Disruption", "All rail suspended / transit = 0%",
                                 res, stress["trns"]), unsafe_allow_html=True)
    with sc3:
        _s40 = max(100, int(st.session_state["staff"] * 0.60))
        st.markdown(_stress_card("Staffing Shortage",
                                 f"−40% staff ({_s40:,} deployed)",
                                 res, stress["staf"]), unsafe_allow_html=True)

    st.markdown("""
    <div style="background:#080808;border:1px solid #141414;border-radius:4px;
                padding:10px 16px;margin-top:12px;font-size:.72rem;color:#333">
      <span style="color:#ff3b3b;font-weight:700">WHY THIS MATTERS &nbsp;</span>
      Operators need to know the worst case before it becomes a headline.
      These tests are pre-computed with the same calibrated engine used for the primary run.
    </div>""", unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════════════════
# FOOTER
# ══════════════════════════════════════════════════════════════════════════════
st.markdown("""
<div style="border-top:1px solid #141414;margin-top:40px;padding-top:14px;
            display:flex;justify-content:space-between;align-items:center">
  <div style="font-size:.62rem;color:#1e1e1e">
    <b style="color:#2a2a2a">NEXUS</b> · Nexus Intelligence ·
    UNLV President's Innovation Challenge 2026
  </div>
  <div style="font-size:.62rem;color:#1e1e1e;font-style:italic">
    Built for venues. Designed to scale to cities.
  </div>
</div>""", unsafe_allow_html=True)
