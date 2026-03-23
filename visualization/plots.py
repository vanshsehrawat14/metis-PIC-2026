"""
Visualization layer — all charts styled for the NEXUS "Nike" dark aesthetic.
Pure black backgrounds, stark white data, volt green for the optimized recommendation.
"""
import plotly.graph_objects as go

# ── Palette ───────────────────────────────────────────────────────────────────
_BG     = "#0d0d0d"
_PAPER  = "rgba(0,0,0,0)"
_GRID   = "#1a1a1a"
_TEXT   = "#aaaaaa"
_MUTED  = "#444444"
_WHITE  = "#ffffff"
_VOLT   = "#c8f135"   # Nike volt green — used only for the recommended option
_ORANGE = "#ff6b35"   # High-risk option
_GRAY   = "#555555"   # Baseline
_RED    = "#ff3b3b"


def build_tradeoff_chart(current_res, top_recs):
    """
    Revenue vs. Congestion Risk.
    Three scenarios: Baseline (gray) · Optimized (volt green) · High Revenue (orange).
    A dashed improvement arrow connects Baseline → Optimized.
    """
    fig = go.Figure()

    x_max = max(current_res["cong_p90"][0] * 100 + 20, 90)
    all_revs = [current_res["rev_mean"][0]] + [r["revenue"] for r in top_recs]
    y_lo = min(all_revs) * 0.82
    y_hi = max(all_revs) * 1.18

    # ── Subtle grid quadrant at the 50% congestion threshold ─────────────────
    mid_rev = current_res["rev_mean"][0]
    fig.add_shape(type="rect", x0=0, x1=50, y0=y_lo, y1=y_hi,
                  fillcolor="rgba(200,241,53,0.02)", line_width=0, layer="below")
    fig.add_shape(type="rect", x0=50, x1=x_max, y0=y_lo, y1=y_hi,
                  fillcolor="rgba(255,59,59,0.02)", line_width=0, layer="below")
    fig.add_vline(x=50, line_dash="dot", line_color="#222222", line_width=1)

    # ── Dashed improvement vector: Baseline → Optimized ──────────────────────
    opt = top_recs[0]
    bx  = current_res["cong_mean"][0] * 100
    by  = current_res["rev_mean"][0]
    ox  = opt["congestion"] * 100
    oy  = opt["revenue"]

    fig.add_annotation(
        x=ox, y=oy, ax=bx, ay=by,
        xref="x", yref="y", axref="x", ayref="y",
        showarrow=True,
        arrowhead=2, arrowsize=1.2, arrowwidth=1.5,
        arrowcolor="#c8f135",
        opacity=0.6,
    )
    # Improvement label mid-arrow
    mid_x = (bx + ox) / 2
    mid_y = (by + oy) / 2 * 1.04
    dx_pct = bx - ox
    dy_m   = oy - by
    fig.add_annotation(
        x=mid_x, y=mid_y,
        text=f"+${dy_m/1e6:.1f}M  −{dx_pct:.0f}% risk",
        showarrow=False,
        font=dict(size=9, color="#c8f135"),
        bgcolor="rgba(0,0,0,0.6)",
        borderpad=3,
    )

    # ── Baseline ──────────────────────────────────────────────────────────────
    fig.add_trace(go.Scatter(
        x=[current_res["cong_mean"][0] * 100],
        y=[current_res["rev_mean"][0]],
        mode="markers+text",
        name="Baseline",
        text=["  Current"],
        textposition="middle right",
        textfont=dict(size=11, color=_GRAY),
        marker=dict(size=12, color=_GRAY, symbol="circle",
                    line=dict(width=1, color="#0d0d0d")),
        customdata=[[
            current_res["wait_mean"][0],
            current_res["cong_mean"][0]*100,
            current_res["rev_mean"][0],
            current_res["brk_mean"][0]*100,
        ]],
        hovertemplate=(
            "<b>Current Config</b><br>"
            "Risk: %{x:.0f}%  Rev: $%{customdata[2]:,.0f}<br>"
            "Wait: %{customdata[0]:.0f} min  Failure: %{customdata[3]:.1f}%"
            "<extra></extra>"
        ),
    ))

    # ── Optimized (volt green — the hero) ────────────────────────────────────
    fig.add_trace(go.Scatter(
        x=[opt["congestion"] * 100],
        y=[opt["revenue"]],
        mode="markers+text",
        name=f"Optimized  [{opt['confidence']:.0f}% conf.]",
        text=["  Recommended"],
        textposition="middle right",
        textfont=dict(size=11, color=_VOLT),
        marker=dict(size=16, color=_VOLT, symbol="circle",
                    line=dict(width=2, color="#0d0d0d")),
        error_y=dict(
            type="data", symmetric=False,
            array=[opt["rev_p90"] - opt["revenue"]],
            arrayminus=[opt["revenue"] - opt["rev_p10"]],
            color=_VOLT, thickness=1, width=5,
        ),
        customdata=[[opt["wait"], opt["congestion"]*100, opt["revenue"], opt["breakdown"]*100]],
        hovertemplate=(
            "<b>Recommended Config</b><br>"
            "Risk: %{customdata[1]:.0f}%  Rev: $%{customdata[2]:,.0f}<br>"
            "Wait: %{customdata[0]:.0f} min  Failure: %{customdata[3]:.1f}%"
            "<extra></extra>"
        ),
    ))

    # ── High Revenue / High Risk (orange) ────────────────────────────────────
    if len(top_recs) >= 3:
        # Pick the option with highest revenue (may be a different index)
        high_rev = max(top_recs, key=lambda r: r["revenue"])
        if high_rev is not opt:
            fig.add_trace(go.Scatter(
                x=[high_rev["congestion"] * 100],
                y=[high_rev["revenue"]],
                mode="markers+text",
                name=f"High Revenue  [{high_rev['confidence']:.0f}% conf.]",
                text=["  High Revenue<br>(High Risk)"],
                textposition="middle right",
                textfont=dict(size=10, color=_ORANGE),
                marker=dict(size=12, color=_ORANGE, symbol="circle",
                            line=dict(width=1.5, color="#0d0d0d")),
            ))

    fig.update_layout(
        xaxis=dict(
            title="Congestion Risk →",
            range=[0, x_max],
            gridcolor=_GRID, zeroline=False,
            tickfont=dict(color=_MUTED, size=10),
            title_font=dict(size=11, color=_MUTED),
        ),
        yaxis=dict(
            title="Revenue ($) →",
            tickformat="$,.0f",
            range=[y_lo, y_hi],
            gridcolor=_GRID, zeroline=False,
            tickfont=dict(color=_MUTED, size=10),
            title_font=dict(size=11, color=_MUTED),
        ),
        plot_bgcolor=_BG,
        paper_bgcolor=_PAPER,
        font=dict(color=_TEXT, family="Inter, sans-serif"),
        height=380,
        margin=dict(l=20, r=90, t=30, b=20),
        legend=dict(
            orientation="h", yanchor="bottom", y=1.02, xanchor="left", x=0,
            font=dict(size=10, color=_TEXT),
            bgcolor="rgba(0,0,0,0)",
        ),
    )
    return fig


def build_radar_chart(env: dict):
    """
    Environmental stress radar — Weather Risk, Traffic Congestion, Parking Scarcity.
    Styled minimal: dark fill, volt green stroke.
    """
    categories = ["Weather Risk", "Traffic Congestion", "Parking Scarcity"]
    values = [
        env["weather_risk"],
        env["traffic_stress"],
        1.0 - env["parking"],
    ]

    fig = go.Figure(data=go.Scatterpolar(
        r=values + [values[0]],
        theta=categories + [categories[0]],
        fill="toself",
        fillcolor="rgba(200,241,53,0.08)",
        line=dict(color=_VOLT, width=2),
        marker=dict(size=5, color=_VOLT),
    ))

    fig.update_layout(
        polar=dict(
            bgcolor="#0d0d0d",
            radialaxis=dict(
                visible=True, range=[0, 1],
                showticklabels=False, showgrid=True,
                gridcolor="#1a1a1a", linecolor="#1a1a1a",
            ),
            angularaxis=dict(
                tickfont=dict(color=_TEXT, size=11),
                gridcolor="#1a1a1a", linecolor="#1a1a1a",
            ),
        ),
        showlegend=False,
        paper_bgcolor=_PAPER,
        margin=dict(l=30, r=30, t=30, b=30),
        height=280,
    )
    return fig
