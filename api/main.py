"""
api/main.py â€” FastAPI application for the Vane simulation engine.

Build 5: REST API endpoints wrapping the queueing network, temporal,
and metrics engines.
Build 6: persistence (Supabase), shareable run URLs, scenario library,
Sentry, env-driven CORS for public deploy.
"""

import os
import uuid
from pathlib import Path
from typing import Optional

import httpx

# Load environment variables from a local .env file (e.g. ANTHROPIC_API_KEY,
# TICKETMASTER_API_KEY, SUPABASE_*) before anything else imports `os.environ`.
# The .env file is git-ignored; production deploys inject env vars directly.
try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parents[1] / ".env")
except ImportError:
    pass

# Sentry is optional â€” initialize only if SENTRY_DSN is set. Must happen
# before FastAPI() is constructed so the integration wires in correctly.
_SENTRY_DSN = os.environ.get("SENTRY_DSN", "").strip()
if _SENTRY_DSN:
    try:
        import sentry_sdk
        from sentry_sdk.integrations.fastapi import FastApiIntegration
        sentry_sdk.init(
            dsn=_SENTRY_DSN,
            environment=os.environ.get("SENTRY_ENVIRONMENT", "production"),
            traces_sample_rate=float(os.environ.get("SENTRY_TRACES_SAMPLE_RATE", "0.1")),
            integrations=[FastApiIntegration()],
        )
    except ImportError:
        pass

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from api.models import (
    SimulationRequest, SimulationResponse,
    TemporalRequest, TemporalResponse,
    ScenarioCompareRequest, CompareResponse,
    WhatIfRequest,
    StressTestRequest, StressTestResponse,
    VenueListResponse, VenueDetailResponse,
    SpecsResponse,
)
from api.engine_bridge import EngineBridge
from api.intelligence import VaneIntelligence
from api.persistence import get_persistence

app = FastAPI(
    title="Vane Industries API",
    description="Predictive intelligence for venue operations",
    version="1.1.0",
)


# â”€â”€ CORS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# CORS_ALLOWED_ORIGINS is comma-separated: "https://vane-industries.pages.dev,https://vane.industries"
# Defaults to "*" for dev convenience. Treat a blank env var the same way so a
# dashboard entry left empty does not silently block every browser origin.
_cors_raw = (os.environ.get("CORS_ALLOWED_ORIGINS") or "*").strip()
if _cors_raw == "*":
    _cors_origins: list[str] = ["*"]
    _cors_credentials = False  # wildcard + credentials is forbidden by the spec
else:
    _cors_origins = [o.strip() for o in _cors_raw.split(",") if o.strip()]
    _cors_credentials = True

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=_cors_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)

bridge = EngineBridge()
persistence = get_persistence()

_DIST_DIR = Path(__file__).resolve().parents[1] / "web" / "dist"


# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
#  Simulation endpoints
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•


@app.post("/simulate", response_model=SimulationResponse)
@app.post("/api/simulate", response_model=SimulationResponse)
async def simulate(req: SimulationRequest):
    """Run a full Monte Carlo simulation on the venue queueing network."""
    try:
        result = bridge.run_simulation(req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Simulation failed: {str(e)}")

    # Optional persistence â€” writes to Supabase when `save=True` and the
    # SUPABASE_* env vars are set. Fails silently on the write side so a
    # Supabase outage never prevents the user from seeing their simulation.
    if req.save and persistence.configured:
        run_id = persistence.save_run(request=req.model_dump(mode="json"), response=result)
        if run_id:
            result["run_id"] = run_id

    return result


@app.post("/simulate/temporal", response_model=TemporalResponse)
@app.post("/api/simulate/temporal", response_model=TemporalResponse)
async def simulate_temporal(req: TemporalRequest):
    """Run a time-resolved simulation across the full event lifecycle."""
    try:
        return bridge.run_temporal(req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Temporal simulation failed: {str(e)}")


@app.post("/scenario/compare", response_model=CompareResponse)
@app.post("/api/scenario/compare", response_model=CompareResponse)
async def compare_scenarios(req: ScenarioCompareRequest):
    """Compare two scenarios and show the operational delta."""
    try:
        return bridge.compare_scenarios(req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Comparison failed: {str(e)}")


@app.post("/scenario/what-if", response_model=CompareResponse)
@app.post("/api/scenario/what-if", response_model=CompareResponse)
async def what_if(req: WhatIfRequest):
    """Apply a perturbation to a base scenario and show the impact."""
    try:
        return bridge.run_what_if(req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"What-if failed: {str(e)}")


@app.post("/stress-test", response_model=StressTestResponse)
@app.post("/api/stress-test", response_model=StressTestResponse)
async def stress_test(req: StressTestRequest):
    """Run predefined stress scenarios against a baseline."""
    try:
        return bridge.run_stress_tests(req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Stress test failed: {str(e)}")


@app.get("/venues", response_model=VenueListResponse)
@app.get("/api/venues", response_model=VenueListResponse)
async def list_venues():
    """List all available venue profiles."""
    return bridge.get_venue_list()


@app.get("/venues/{venue_id}", response_model=VenueDetailResponse)
@app.get("/api/venues/{venue_id}", response_model=VenueDetailResponse)
async def get_venue(venue_id: str):
    """Get detailed profile and graph topology for a specific venue."""
    try:
        return bridge.get_venue_detail(venue_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.get("/specs", response_model=SpecsResponse)
@app.get("/api/specs", response_model=SpecsResponse)
async def get_specs():
    """Get the technical specification of the Vane simulation engine."""
    return bridge.get_specs()


@app.get("/health")
@app.get("/api/health")
async def health():
    try:
        from data.sources.registry import get_data_sources
        reg = get_data_sources()
        data_summary = reg["summary"]
    except Exception as e:
        data_summary = {"error": f"{type(e).__name__}: {e}"}

    return {
        "status": "operational",
        "engine": "vane_network_v1",
        "venues_loaded": len(bridge.venues),
        "intelligence": {
            "available": bool(os.environ.get("ANTHROPIC_API_KEY")),
            "model": os.environ.get("ANTHROPIC_MODEL", "claude-sonnet-4-6"),
        },
        "persistence": {
            "configured": persistence.configured,
            "reachable": persistence.reachable() if persistence.configured else False,
        },
        "observability": {
            "sentry": bool(_SENTRY_DSN),
        },
        "data_sources": data_summary,
    }


@app.get("/ready")
@app.get("/api/ready")
async def ready():
    """
    Lightweight readiness probe for load balancers and Railway healthchecks.

    Keep this path dependency-free: it should not call external services or
    optional integrations during boot.
    """
    return {
        "status": "ready",
        "engine": "vane_network_v1",
        "venues_loaded": len(bridge.venues),
        "persistence_configured": persistence.configured,
    }


@app.get("/data/sources")
@app.get("/api/data/sources")
async def data_sources():
    """
    Return the full data-source registry: every source Vane uses, its kind
    (live / cached / dataset / literature), its URL, license, availability,
    and freshness. Judges and auditors can inspect this to verify that the
    numbers shown in the UI come from real, citable data.
    """
    from data.sources.registry import get_data_sources
    return get_data_sources()


# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
#  Persisted runs â€” shareable URLs
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•


@app.get("/runs/{run_id}")
@app.get("/api/runs/{run_id}")
async def get_run(run_id: str):
    """
    Fetch a persisted simulation run by uuid. Used by the /runs/:id route in
    the SPA to hydrate the shared scenario back into the main UI state.
    """
    if not persistence.configured:
        raise HTTPException(status_code=503, detail="Persistence is not configured on this server.")
    row = persistence.get_run(run_id)
    if not row:
        raise HTTPException(status_code=404, detail="Run not found.")
    return {
        "id": row["id"],
        "created_at": row.get("created_at"),
        "venue_id": row.get("venue_id"),
        "event_type": row.get("event_type"),
        "attendance": row.get("attendance"),
        "service_rate_tier": row.get("service_rate_tier"),
        "request": row.get("request_json"),
        "response": row.get("response_json"),
    }


# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
#  Scenario library â€” canonical seeded scenarios
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•


@app.get("/scenarios")
@app.get("/api/scenarios")
async def list_scenarios():
    """
    List canonical scenarios (Super Bowl LVIII, UFC 306, CES 2026, ...).
    Read from Supabase scenario_library table. Returns [] when persistence
    is not configured so the UI can still render gracefully.
    """
    return {"scenarios": persistence.list_scenarios()}


@app.get("/scenarios/{slug}")
@app.get("/api/scenarios/{slug}")
async def get_scenario(slug: str):
    if not persistence.configured:
        raise HTTPException(status_code=503, detail="Persistence is not configured on this server.")
    row = persistence.get_scenario(slug)
    if not row:
        raise HTTPException(status_code=404, detail="Scenario not found.")
    return row


# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
#  Intelligence Layer â€” Natural Language Interface
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

class ChatRequest(BaseModel):
    message: str
    conversation_id: Optional[str] = None
    scenario: Optional[dict] = None


class ChatResponse(BaseModel):
    response: str
    tool_calls_made: list[str]
    simulation_results: Optional[list] = None
    web_searches: Optional[list] = None
    conversation_id: str


# In-memory write-through cache for conversations. Supabase is the source of
# truth; the cache saves ~1 round-trip per chat turn on warm instances.
_conversations: dict[str, VaneIntelligence] = {}


def _hydrate_conversation(conv_id: str) -> VaneIntelligence:
    """
    Look up `conv_id` in the write-through cache; on miss, try to rehydrate
    from Supabase; on full miss, start a fresh conversation.
    """
    if conv_id in _conversations:
        return _conversations[conv_id]

    mi = VaneIntelligence()
    if persistence.configured:
        row = persistence.load_conversation(conv_id)
        if row and isinstance(row.get("messages"), list):
            mi.conversation_history = row["messages"]
    _conversations[conv_id] = mi
    return mi


@app.post("/chat", response_model=ChatResponse)
@app.post("/api/chat", response_model=ChatResponse)
async def chat(req: ChatRequest):
    """
    Natural language interface to the Vane simulation engine.
    Send a message in plain English, get simulation-backed operational intelligence.
    """
    conv_id = req.conversation_id or str(uuid.uuid4())
    mi = _hydrate_conversation(conv_id)

    try:
        result = await mi.chat(req.message, scenario=req.scenario)
    except ValueError as e:
        # Missing API key or bad input â€” 503 so the UI can render a setup hint.
        raise HTTPException(status_code=503, detail=str(e))
    except httpx.HTTPError as e:
        raise HTTPException(
            status_code=503,
            detail=(
                "Intelligence provider unavailable. Check API key, network access, "
                "and provider status."
            ),
        ) from e
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Intelligence layer error: {str(e)}")

    # Write-through to Supabase (best-effort; cache is still authoritative on
    # this process). Failure here is logged but does not block the response.
    if persistence.configured:
        persistence.save_conversation(
            conv_id,
            mi.conversation_history,
            scenario=req.scenario,
        )

    return ChatResponse(
        response=result["response"],
        tool_calls_made=result["tool_calls_made"],
        simulation_results=result.get("simulation_results"),
        web_searches=result.get("web_searches"),
        conversation_id=conv_id,
    )


@app.delete("/chat/{conversation_id}")
@app.delete("/api/chat/{conversation_id}")
async def end_conversation(conversation_id: str):
    """Clear a conversation's history."""
    _conversations.pop(conversation_id, None)
    if persistence.configured:
        persistence.delete_conversation(conversation_id)
    return {"status": "cleared"}


# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
#  Optional static hosting (single-origin deployment)
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
#
# If you deploy FastAPI as the primary service, you can also serve the built Vite
# app from this same origin. Set SERVE_WEB_DIST=1 and ensure `web/dist` exists.
#
if os.environ.get("SERVE_WEB_DIST") == "1" and _DIST_DIR.exists():
    app.mount("/", StaticFiles(directory=str(_DIST_DIR), html=True), name="web")

    @app.get("/{full_path:path}")
    async def spa_fallback(full_path: str):  # noqa: ARG001
        index = _DIST_DIR / "index.html"
        if index.exists():
            return FileResponse(str(index))
        raise HTTPException(status_code=404, detail="web dist not found")
