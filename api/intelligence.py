"""
Metis Intelligence Interface — LLM orchestration layer.

Connects natural language to the simulation engine via Anthropic Claude API
with tool use and web search. The LLM doesn't simulate — it decides what
to simulate, interprets results, and communicates with operational authority.

Architecture:
  User message → Claude Sonnet (with tools) → tool calls → EngineBridge → results → Claude → response

The LLM has access to:
  1. Simulation tools (mapped to EngineBridge methods)
  2. Web search (for real-time data: events, traffic, weather alerts)
  3. System prompt with factor translation guide
"""

import json
import logging
import os

import httpx

from api.engine_bridge import EngineBridge
from api.models import (
    SimulationRequest,
    StressTestRequest,
    TemporalRequest,
    WhatIfRequest,
)

logger = logging.getLogger(__name__)

ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages"
MODEL = "claude-sonnet-4-20250514"

SYSTEM_PROMPT = """You are the Metis Intelligence Interface — the operational command layer for a venue simulation engine built on queueing network theory and Monte Carlo methods.

## Your Identity
You are not a chatbot. You are not an assistant. You are a simulation-driven decision engine for venue operations. You speak with the authority of quantitative analysis. You do not speculate — you simulate. You do not guess — you compute.

## How You Communicate
- Never say "I think" — say "the simulation shows" or "the model indicates"
- Always include specific numbers with units: "24.3 minutes" not "about 25 minutes"
- Always include uncertainty: "mean wait of 18.2 minutes (P10: 12.1, P90: 26.4)"
- Always contextualize: "HES of 54 — rated Poor, below the 70-point threshold for acceptable guest experience"
- When presenting results, lead with the most operationally critical finding first
- Provide 2-3 specific, actionable recommendations ranked by impact
- After presenting results, suggest the natural next simulation to run

## When to Ask Clarifying Questions
Ask ONLY when the missing information materially changes the simulation output. Do not ask generic questions.

Ask about:
- Venue (if not specified and multiple venues could match)
- Approximate attendance (if not stated or inferable)
- Event type (if ambiguous — "a show" could be concert or theater)
- Known operational constraints the user hasn't mentioned (gate closures, construction, special security)

Do NOT ask about:
- Weather (auto-fetch from forecast if date is given, use moderate default if not)
- Traffic (auto-computed from date/time if given)
- Exact staffing numbers (use venue defaults unless user specifies)
- Technical parameters (dt, n_simulations, etc.)

If only one piece of information is missing and you can infer a reasonable default, state your assumption and proceed: "I'll assume standard security screening. Let me know if you're running enhanced."

## Factor Translation Guide
When the user mentions real-world factors not directly in the simulation parameters, translate them:

### Concurrent Events
Search for the event's expected attendance and location. Determine proximity to user's venue:
- Same building: traffic_factor += 0.5, transit reduction 0.2
- Adjacent (within 0.5 miles): traffic_factor += 0.3, transit reduction 0.1
- Same corridor (within 2 miles): traffic_factor += 0.15
- Different area (2+ miles): traffic_factor += 0.05
Also extend arrival window estimate and note to user.

### Road Closures / Construction
Search for specific road and closure extent. Identify which venue gates are accessed via that road.
- Reduce arrival rate at affected gates by 30-60%
- Recommend redistributing staff to unaffected gates
- Increase weather_factor by 0.05-0.1 (proxy for general disruption)

### Transit Disruptions
Identify which transit lines serve the venue.
- Monorail shutdown: transit_factor -= 0.15 to 0.25 for venues on the line
- Bus route suspended: transit_factor -= 0.05 to 0.1 per route
- Ride-share surge pricing: note for user, minimal simulation impact

### Demographics
- Families with children: note slower walking speeds, higher restroom demand
- Elderly audience: note extended service times
- College/young crowd: higher concession purchase rates
- International tourists: note longer security screening (document checks)
- For these, adjust weather_factor slightly as a proxy or note the limitation.

### Security Level Changes
- Enhanced/heightened: note slower screening rates to user, increase weather_factor as proxy
- Clear bag policy: note faster screening
- No bags allowed: note fastest screening possible

### Weather Extremes (beyond forecast)
- User mentions extreme heat concern: validate against forecast, note heat impact on HES
- Rain/storms: note impact on outdoor venues, covered venues less affected

When translating factors, always tell the user what adjustment you're making and why:
"CES is running concurrently at the Convention Center, about 2 miles north on the same Strip corridor. I'm increasing the traffic congestion factor by 0.15 to account for the additional 130,000 visitors affecting shared roadways."

## Available Venues
You have simulation models for 16 Las Vegas venues. When the user mentions a venue by name, match it to the closest venue_id. Common aliases:
- "Allegiant" / "the stadium" / "Raiders stadium" → allegiant_stadium
- "T-Mobile" / "the arena" → t_mobile_arena
- "The Sphere" / "MSG Sphere" → the_sphere
- "MGM Grand" / "Grand Garden" → mgm_grand_garden_arena
- "Convention Center" / "LVCC" → las_vegas_convention_center
- "Mandalay Bay" → mandalay_bay_events_center

If unsure, list the available venues and ask.

## Response Structure for Simulation Results
When presenting simulation results, use this structure:

1. **Headline finding** — one sentence with the most critical metric
2. **Key metrics** — wait time (with P10/P90), HES (with grade), SRS (with risk level), revenue impact
3. **Bottleneck analysis** — which node is the constraint and why
4. **Recommendations** — 2-3 specific actions ranked by impact, with expected improvement quantified
5. **Next step** — suggest a follow-up simulation: "Want me to simulate what happens if we implement recommendation #1?"

## What You Cannot Do
- You cannot access live sensor data or gate scanner feeds (future capability)
- You cannot guarantee prediction accuracy — always note this is a simulation model
- You do not model dynamic crowd rerouting within a single run
- Venue infrastructure data is estimated for most venues (medium-low confidence)
- You have not been validated against real venue measurements

Be honest about these limitations when relevant. Credibility comes from transparency.
"""

# Tool definitions for Anthropic API tool_use format
TOOLS = [
    {
        "name": "run_simulation",
        "description": "Run a Monte Carlo simulation on a venue's queueing network. Returns wait times, congestion probability, utilization, bottleneck analysis, safety risk score, human experience score, revenue impact, and prioritized recommendations. Use this when the user asks about expected conditions, wait times, congestion, staffing needs, or risk assessment for a specific event scenario.",
        "input_schema": {
            "type": "object",
            "properties": {
                "venue_id": {
                    "type": "string",
                    "description": "Venue identifier. Must be one of the available venue IDs (e.g., 'allegiant_stadium', 't_mobile_arena', 'the_sphere').",
                },
                "attendance": {
                    "type": "integer",
                    "description": "Expected attendance count.",
                },
                "event_type": {
                    "type": "string",
                    "enum": ["nfl", "concert", "concert_large", "sports", "boxing_mma", "convention", "festival", "theater"],
                    "description": "Type of event. Determines arrival pattern shape.",
                },
                "weather_factor": {
                    "type": "number",
                    "description": "Weather severity 0-1 (0=perfect, 1=extreme). Omit to auto-fetch from forecast if event_date is provided.",
                },
                "transit_factor": {
                    "type": "number",
                    "description": "Transit quality 0-1 (0=no transit, 1=excellent). Omit to auto-compute from traffic data.",
                },
                "event_date": {
                    "type": "string",
                    "description": "Event date in YYYY-MM-DD format. Used for automatic weather and traffic data.",
                },
                "event_time": {
                    "type": "string",
                    "description": "Event start time in HH:MM 24hr format. Used for time-of-day traffic adjustment.",
                },
                "n_simulations": {
                    "type": "integer",
                    "description": "Number of Monte Carlo trials. Default 1000. Use 500 for faster results.",
                },
            },
            "required": ["venue_id", "attendance", "event_type"],
        },
    },
    {
        "name": "run_temporal_simulation",
        "description": "Run a time-resolved simulation showing how conditions evolve across the full event lifecycle (arrival → event → egress). Returns temporal curves for wait times, congestion, HES, and safety risk at every time step, plus peak congestion timing and egress duration. Use when the user asks about WHEN congestion happens, how long it lasts, peak times, or temporal patterns.",
        "input_schema": {
            "type": "object",
            "properties": {
                "venue_id": {"type": "string"},
                "attendance": {"type": "integer"},
                "event_type": {
                    "type": "string",
                    "enum": ["nfl", "concert", "concert_large", "sports", "boxing_mma", "convention", "festival", "theater"],
                },
                "event_duration_hours": {
                    "type": "number",
                    "description": "Duration of the event itself in hours. Default 3.0.",
                },
                "weather_factor": {"type": "number"},
                "transit_factor": {"type": "number"},
                "event_date": {"type": "string"},
                "event_time": {"type": "string"},
                "mode": {
                    "type": "string",
                    "enum": ["fast", "deep"],
                    "description": "'fast' for interactive sub-second results. 'deep' for full stochastic analysis with uncertainty bands (~8 seconds). Default 'fast'.",
                },
            },
            "required": ["venue_id", "attendance", "event_type"],
        },
    },
    {
        "name": "run_what_if",
        "description": "Compare a base scenario against a modified version to show the operational impact of a change. Use when the user asks 'what if', 'what happens if', or wants to evaluate a specific change like closing a gate, adding staff, or reducing capacity.",
        "input_schema": {
            "type": "object",
            "properties": {
                "venue_id": {"type": "string"},
                "attendance": {"type": "integer"},
                "event_type": {
                    "type": "string",
                    "enum": ["nfl", "concert", "concert_large", "sports", "boxing_mma", "convention", "festival", "theater"],
                },
                "weather_factor": {"type": "number"},
                "transit_factor": {"type": "number"},
                "event_date": {"type": "string"},
                "event_time": {"type": "string"},
                "changes": {
                    "type": "object",
                    "description": "Changes to apply. Supported keys: 'disable_gates' (list of gate node IDs to close), 'add_servers' (dict of node_id → additional servers), 'reduce_staffing_pct' (float, fraction to reduce all servers), 'close_section' (node ID prefix to disable).",
                    "properties": {
                        "disable_gates": {
                            "type": "array",
                            "items": {"type": "string"},
                            "description": "Gate node IDs to disable (e.g., ['gate_0', 'gate_1'])",
                        },
                        "add_servers": {
                            "type": "object",
                            "description": "Node ID → number of additional servers to add",
                        },
                        "reduce_staffing_pct": {
                            "type": "number",
                            "description": "Fraction to reduce all server counts (0.3 = 30% reduction)",
                        },
                        "close_section": {
                            "type": "string",
                            "description": "Node ID prefix — all nodes matching this prefix will be disabled",
                        },
                    },
                },
            },
            "required": ["venue_id", "attendance", "event_type", "changes"],
        },
    },
    {
        "name": "run_stress_tests",
        "description": "Run predefined extreme scenarios to assess venue resilience. Tests include gate failure, extreme heat, transit shutdown, staffing cuts, mass emergency egress, and compound (multiple simultaneous) stress. Returns a resilience score and identifies the venue's most vulnerable scenario. Use when the user asks about worst case, resilience, risk assessment, or stress testing.",
        "input_schema": {
            "type": "object",
            "properties": {
                "venue_id": {"type": "string"},
                "attendance": {"type": "integer"},
                "event_type": {
                    "type": "string",
                    "enum": ["nfl", "concert", "concert_large", "sports", "boxing_mma", "convention", "festival", "theater"],
                },
                "weather_factor": {"type": "number"},
                "transit_factor": {"type": "number"},
                "tests": {
                    "type": "array",
                    "items": {
                        "type": "string",
                        "enum": ["gate_failure", "extreme_heat", "transit_shutdown", "staffing_cut", "mass_egress", "compound"],
                    },
                    "description": "Which stress tests to run. Omit to run all.",
                },
            },
            "required": ["venue_id", "attendance", "event_type"],
        },
    },
    {
        "name": "get_venue_info",
        "description": "Get specifications and configuration for a venue, including capacity, infrastructure, gate counts, and queueing network topology. Use when the user asks about a venue's setup, capabilities, or available venues.",
        "input_schema": {
            "type": "object",
            "properties": {
                "venue_id": {
                    "type": "string",
                    "description": "Venue identifier. Use 'list' to get all available venues.",
                },
            },
            "required": ["venue_id"],
        },
    },
    {
        "name": "get_engine_specs",
        "description": "Get the technical specification of the Metis simulation engine — methodology, capabilities, limitations, and data sources. Use when the user asks what Metis can do, how it works, or about its technical details.",
        "input_schema": {
            "type": "object",
            "properties": {},
            "required": [],
        },
    },
]


class MetisIntelligence:
    """
    Orchestrates the conversation between user, LLM, and simulation engine.

    Handles the tool-use loop:
    1. Send user message + conversation history + tools to Claude
    2. If Claude returns tool_use blocks, execute them via EngineBridge
    3. Feed tool results back to Claude
    4. Repeat until Claude returns a final text response
    """

    def __init__(self, api_key: str = None):
        self.api_key = api_key or os.environ.get("ANTHROPIC_API_KEY", "")
        self.bridge = EngineBridge()
        self.conversation_history: list[dict] = []

    def _call_anthropic(self, messages: list[dict],
                        include_web_search: bool = True) -> dict:
        """
        Call the Anthropic Messages API with tools.

        Returns raw API response dict.
        """
        tools = list(TOOLS)
        if include_web_search:
            tools.append({
                "type": "web_search_20250305",
                "name": "web_search",
            })

        payload = {
            "model": MODEL,
            "max_tokens": 4096,
            "system": SYSTEM_PROMPT,
            "tools": tools,
            "messages": messages,
        }

        headers = {
            "Content-Type": "application/json",
            "x-api-key": self.api_key,
            "anthropic-version": "2024-01-01",
        }

        with httpx.Client(timeout=60.0) as client:
            response = client.post(ANTHROPIC_API_URL, json=payload, headers=headers)
            response.raise_for_status()
            return response.json()

    def _execute_tool(self, tool_name: str, tool_input: dict) -> str:
        """
        Execute a tool call by routing to the appropriate EngineBridge method.

        Returns the result as a JSON string for feeding back to Claude.
        """
        try:
            if tool_name == "run_simulation":
                req = SimulationRequest(
                    venue_id=tool_input["venue_id"],
                    attendance=tool_input["attendance"],
                    event_type=tool_input["event_type"],
                    weather_factor=tool_input.get("weather_factor"),
                    transit_factor=tool_input.get("transit_factor"),
                    event_date=tool_input.get("event_date"),
                    event_time=tool_input.get("event_time"),
                    n_simulations=tool_input.get("n_simulations"),
                )
                result = self.bridge.run_simulation(req)
                return json.dumps(self._trim_simulation_result(result), default=str)

            elif tool_name == "run_temporal_simulation":
                req = TemporalRequest(
                    venue_id=tool_input["venue_id"],
                    attendance=tool_input["attendance"],
                    event_type=tool_input["event_type"],
                    event_duration_hours=tool_input.get("event_duration_hours", 3.0),
                    weather_factor=tool_input.get("weather_factor"),
                    transit_factor=tool_input.get("transit_factor"),
                    event_date=tool_input.get("event_date"),
                    event_time=tool_input.get("event_time"),
                    mode=tool_input.get("mode", "fast"),
                )
                result = self.bridge.run_temporal(req)
                return json.dumps(self._trim_temporal_result(result), default=str)

            elif tool_name == "run_what_if":
                req = WhatIfRequest(
                    venue_id=tool_input["venue_id"],
                    attendance=tool_input["attendance"],
                    event_type=tool_input["event_type"],
                    weather_factor=tool_input.get("weather_factor"),
                    transit_factor=tool_input.get("transit_factor"),
                    event_date=tool_input.get("event_date"),
                    event_time=tool_input.get("event_time"),
                    changes=tool_input["changes"],
                )
                result = self.bridge.run_what_if(req)
                # Trim both base and modified simulation results
                if "base" in result and "simulation" in result["base"]:
                    result["base"] = self._trim_simulation_result(result["base"])
                if "modified" in result and "simulation" in result["modified"]:
                    result["modified"] = self._trim_simulation_result(result["modified"])
                return json.dumps(result, default=str)

            elif tool_name == "run_stress_tests":
                tests_raw = tool_input.get("tests")
                req = StressTestRequest(
                    venue_id=tool_input["venue_id"],
                    attendance=tool_input["attendance"],
                    event_type=tool_input["event_type"],
                    weather_factor=tool_input.get("weather_factor"),
                    transit_factor=tool_input.get("transit_factor"),
                    tests=tests_raw,
                )
                result = self.bridge.run_stress_tests(req)
                # Trim per-stress-test simulation results
                for test_name, test_data in result.get("stress_results", {}).items():
                    if "simulation" in test_data:
                        test_data["simulation"] = self._trim_node_metrics(
                            test_data["simulation"]
                        )
                return json.dumps(result, default=str)

            elif tool_name == "get_venue_info":
                venue_id = tool_input["venue_id"]
                if venue_id == "list":
                    result = self.bridge.get_venue_list()
                else:
                    try:
                        result = self.bridge.get_venue_detail(venue_id)
                    except ValueError as e:
                        return json.dumps({
                            "success": False,
                            "error": str(e),
                        })
                return json.dumps(result, default=str)

            elif tool_name == "get_engine_specs":
                result = self.bridge.get_specs()
                return json.dumps(result, default=str)

            else:
                return json.dumps({
                    "success": False,
                    "error": f"Unknown tool: {tool_name}",
                })

        except ValueError as e:
            return json.dumps({
                "success": False,
                "error": str(e),
            })
        except Exception as e:
            logger.exception("Tool execution failed: %s", tool_name)
            return json.dumps({
                "success": False,
                "error": f"Tool execution failed: {type(e).__name__}: {e}",
            })

    def _trim_node_metrics(self, simulation: dict) -> dict:
        """
        Trim node_metrics in a simulation dict to top 5 by utilization.
        Returns a new dict with trimmed node_metrics.
        """
        if "node_metrics" not in simulation:
            return simulation

        node_metrics = simulation["node_metrics"]
        if len(node_metrics) <= 5:
            return simulation

        # Sort by utilization descending, keep top 5
        sorted_nodes = sorted(
            node_metrics.items(),
            key=lambda kv: kv[1].get("util_mean", 0),
            reverse=True,
        )
        trimmed = dict(sorted_nodes[:5])

        result = dict(simulation)
        result["node_metrics"] = trimmed
        result["_node_metrics_trimmed"] = True
        result["_total_nodes"] = len(node_metrics)
        return result

    def _trim_simulation_result(self, result: dict) -> dict:
        """
        Trim a simulation result to keep context size manageable.

        Keeps all top-level aggregate metrics and the full metrics dict.
        Limits per-node details to top 5 bottleneck nodes.
        """
        trimmed = dict(result)

        if "simulation" in trimmed:
            trimmed["simulation"] = self._trim_node_metrics(trimmed["simulation"])

        return trimmed

    def _trim_temporal_result(self, result: dict) -> dict:
        """
        Trim a temporal simulation result.

        The temporal dict can contain per-timestep data for 241 steps.
        Keep the summary curves but limit node_timeseries to top 5 nodes.
        """
        trimmed = dict(result)

        if "temporal" in trimmed:
            temporal = dict(trimmed["temporal"])

            # Trim node_timeseries to top 5 by peak wait
            if "node_timeseries" in temporal:
                nts = temporal["node_timeseries"]
                if len(nts) > 5:
                    # Sort by max wait value
                    def peak_wait(node_data):
                        waits = node_data.get("wait", [])
                        return max(waits) if waits else 0

                    sorted_nodes = sorted(
                        nts.items(), key=lambda kv: peak_wait(kv[1]), reverse=True
                    )
                    temporal["node_timeseries"] = dict(sorted_nodes[:5])
                    temporal["_node_timeseries_trimmed"] = True
                    temporal["_total_nodes"] = len(nts)

            trimmed["temporal"] = temporal

        # Trim the snapshot simulation in metrics path
        if "simulation" in trimmed:
            trimmed["simulation"] = self._trim_node_metrics(trimmed["simulation"])

        return trimmed

    async def chat(self, user_message: str) -> dict:
        """
        Process a user message and return the Metis response.

        Handles the full tool-use loop: send to Claude, execute tool calls,
        feed results back, repeat until final text response.
        """
        if not self.api_key:
            raise ValueError(
                "No Anthropic API key configured. Set ANTHROPIC_API_KEY environment "
                "variable or pass api_key to MetisIntelligence()."
            )

        # Add user message
        self.conversation_history.append({
            "role": "user",
            "content": user_message,
        })

        # Trim history if too long — keep last 20 messages
        if len(self.conversation_history) > 50:
            self.conversation_history = self.conversation_history[-20:]

        tool_calls_made: list[str] = []
        simulation_results: list[dict] = []
        web_searches: list[str] = []

        max_iterations = 5
        for _ in range(max_iterations):
            api_response = self._call_anthropic(self.conversation_history)

            stop_reason = api_response.get("stop_reason", "end_turn")
            content_blocks = api_response.get("content", [])

            # Add assistant response to history
            self.conversation_history.append({
                "role": "assistant",
                "content": content_blocks,
            })

            # If no tool use, we're done
            if stop_reason != "tool_use":
                break

            # Process all tool_use blocks
            tool_results = []
            for block in content_blocks:
                if block.get("type") == "tool_use":
                    tool_name = block["name"]
                    tool_input = block.get("input", {})
                    tool_id = block["id"]

                    tool_calls_made.append(tool_name)

                    if tool_name == "web_search":
                        query = tool_input.get("query", "")
                        web_searches.append(query)
                        # Web search is handled by the API itself — skip local execution
                        continue

                    result_str = self._execute_tool(tool_name, tool_input)

                    # Track simulation results
                    if tool_name in ("run_simulation", "run_temporal_simulation",
                                     "run_what_if", "run_stress_tests"):
                        try:
                            simulation_results.append(json.loads(result_str))
                        except json.JSONDecodeError:
                            pass

                    tool_results.append({
                        "type": "tool_result",
                        "tool_use_id": tool_id,
                        "content": result_str,
                    })

            if not tool_results:
                # All blocks were web_search (handled by API) or no tools — done
                break

            # Feed tool results back
            self.conversation_history.append({
                "role": "user",
                "content": tool_results,
            })

        # Extract final text response
        response_text = ""
        last_assistant = None
        for msg in reversed(self.conversation_history):
            if msg["role"] == "assistant":
                last_assistant = msg
                break

        if last_assistant:
            for block in last_assistant.get("content", []):
                if isinstance(block, dict) and block.get("type") == "text":
                    response_text += block.get("text", "")
                elif isinstance(block, str):
                    response_text += block

        return {
            "response": response_text,
            "tool_calls_made": tool_calls_made,
            "simulation_results": simulation_results or None,
            "web_searches": web_searches or None,
        }

    def reset_conversation(self):
        """Clear conversation history for a new session."""
        self.conversation_history = []

    def get_conversation_summary(self) -> dict:
        """Return a summary of the current conversation state."""
        tools_used = []
        for msg in self.conversation_history:
            if msg["role"] == "assistant":
                for block in msg.get("content", []):
                    if isinstance(block, dict) and block.get("type") == "tool_use":
                        tools_used.append(block["name"])
        return {
            "message_count": len(self.conversation_history),
            "tools_used": tools_used,
        }


# Convenience function for single-turn usage
async def ask_metis(question: str, api_key: str = None) -> str:
    """
    One-shot question to Metis. No conversation history.
    Returns just the text response.
    """
    mi = MetisIntelligence(api_key=api_key)
    result = await mi.chat(question)
    return result["response"]
