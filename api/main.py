"""
api/main.py — FastAPI application for the Metis simulation engine.

Build 5: REST API endpoints wrapping the queueing network, temporal,
and metrics engines.
"""

import os
import uuid
from pathlib import Path
from typing import Optional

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
from api.intelligence import MetisIntelligence

app = FastAPI(
    title="Metis Industries API",
    description="Predictive intelligence for venue operations",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

bridge = EngineBridge()

_DIST_DIR = Path(__file__).resolve().parents[1] / "web" / "dist"


@app.post("/simulate", response_model=SimulationResponse)
@app.post("/api/simulate", response_model=SimulationResponse)
async def simulate(req: SimulationRequest):
    """Run a full Monte Carlo simulation on the venue queueing network."""
    try:
        return bridge.run_simulation(req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Simulation failed: {str(e)}")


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
    """Get the technical specification of the Metis simulation engine."""
    return bridge.get_specs()


@app.get("/health")
@app.get("/api/health")
async def health():
    return {
        "status": "operational",
        "engine": "metis_network_v1",
        "venues_loaded": len(bridge.venues),
    }


# ═══════════════════════════════════════════════════════════════════════════════
#  Intelligence Layer — Natural Language Interface
# ═══════════════════════════════════════════════════════════════════════════════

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


# In-memory conversation store
_conversations: dict[str, MetisIntelligence] = {}


@app.post("/chat", response_model=ChatResponse)
@app.post("/api/chat", response_model=ChatResponse)
async def chat(req: ChatRequest):
    """
    Natural language interface to the Metis simulation engine.
    Send a message in plain English, get simulation-backed operational intelligence.
    """
    conv_id = req.conversation_id or str(uuid.uuid4())

    if conv_id not in _conversations:
        _conversations[conv_id] = MetisIntelligence()

    mi = _conversations[conv_id]

    try:
        result = await mi.chat(req.message, scenario=req.scenario)
        return ChatResponse(
            response=result["response"],
            tool_calls_made=result["tool_calls_made"],
            simulation_results=result.get("simulation_results"),
            web_searches=result.get("web_searches"),
            conversation_id=conv_id,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Intelligence layer error: {str(e)}")


@app.delete("/chat/{conversation_id}")
@app.delete("/api/chat/{conversation_id}")
async def end_conversation(conversation_id: str):
    """Clear a conversation's history."""
    if conversation_id in _conversations:
        del _conversations[conversation_id]
    return {"status": "cleared"}


# ═══════════════════════════════════════════════════════════════════════════════
#  Optional static hosting (single-origin deployment)
# ═══════════════════════════════════════════════════════════════════════════════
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
