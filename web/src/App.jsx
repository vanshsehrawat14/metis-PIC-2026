import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  chat as chatRequest,
  clearConversation,
  compareScenarios,
  getDataSources,
  getHealth,
  getRun,
  getSpecs,
  getVenue,
  getVenues,
  listScenarios,
  simulate,
  simulateTemporal,
  stressTest,
  whatIf,
} from "./utils/api";
import { userFacingMessage, sanitizeForTicker } from "./utils/errors.js";

const EVENT_OPTIONS = [
  { id: "nfl", name: "NFL Game", desc: "Stadium arrival peak" },
  { id: "concert", name: "Arena Concert", desc: "Late compressed arrival" },
  { id: "concert_large", name: "Large Concert", desc: "Floor capacity enabled" },
  { id: "sports", name: "Sports Event", desc: "Balanced ingress pattern" },
  { id: "boxing_mma", name: "Boxing / MMA", desc: "Late undercard surge" },
  { id: "convention", name: "Convention", desc: "Rolling arrivals" },
  { id: "festival", name: "Festival", desc: "Extended arrival window" },
  { id: "theater", name: "Residency / Theater", desc: "Punctual reserved seating" },
];

const EVENT_PROFILES = {
  nfl: { alpha: 2.5, beta: 1.8, windowMinutes: 150 },
  concert: { alpha: 3.5, beta: 1.5, windowMinutes: 120 },
  concert_large: { alpha: 3.8, beta: 1.3, windowMinutes: 120 },
  sports: { alpha: 2.5, beta: 1.8, windowMinutes: 120 },
  boxing_mma: { alpha: 3.0, beta: 1.5, windowMinutes: 120 },
  convention: { alpha: 1.8, beta: 2.2, windowMinutes: 180 },
  festival: { alpha: 2.0, beta: 2.0, windowMinutes: 240 },
  theater: { alpha: 2.8, beta: 2.0, windowMinutes: 90 },
};

const STRESS_META = {
  gate_failure: {
    label: "Gate Failure",
    detail: "Random gate and security checkpoint disabled",
  },
  extreme_heat: {
    label: "Extreme Heat",
    detail: "Service rates degraded by heat exposure",
  },
  transit_shutdown: {
    label: "Transit Shutdown",
    detail: "Transit access collapses toward emergency fallback",
  },
  staffing_cut: {
    label: "Staffing Cut",
    detail: "Service nodes drop 40% staffing",
  },
  mass_egress: {
    label: "Mass Egress",
    detail: "Emergency release profile across the full venue",
  },
  compound: {
    label: "Compound Event",
    detail: "Gate loss plus heat plus service degradation",
  },
};

const CHAT_TOOL_LABELS = {
  run_simulation: "Ran Monte Carlo simulation",
  run_temporal_simulation: "Ran temporal simulation",
  run_what_if: "Ran what-if analysis",
  run_stress_tests: "Ran stress panel",
  get_venue_info: "Retrieved venue profile",
  get_engine_specs: "Retrieved engine specification",
};

const SECTION_NAV = [
  { id: "results", label: "Output" },
  { id: "network", label: "Network" },
  { id: "temporal", label: "Lifecycle" },
  { id: "stress", label: "Stress" },
  { id: "whatif", label: "What-If" },
  { id: "chat", label: "Ask" },
  { id: "math", label: "Math" },
];

const INITIAL_FORM = {
  eventType: "nfl",
  attendance: 55000,
  factorMode: "manual",
  weather: 30,
  transit: 50,
  eventDate: "",
  eventTime: "18:00",
  serviceRateTier: "operational",
};

export default function App() {
  const [venues, setVenues] = useState([]);
  const [venueDetails, setVenueDetails] = useState({});
  const [specs, setSpecs] = useState(null);
  const [health, setHealth] = useState(null);
  const [dataSources, setDataSources] = useState(null);
  const [selectedVenueId, setSelectedVenueId] = useState("");
  const [form, setForm] = useState(INITIAL_FORM);
  const [phase, setPhase] = useState("setup");
  const [bootLoading, setBootLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const [runConfig, setRunConfig] = useState(null);
  const [simulationResult, setSimulationResult] = useState(null);
  const [temporalResult, setTemporalResult] = useState(null);
  const [stressResult, setStressResult] = useState(null);
  const [stressLoading, setStressLoading] = useState(false);
  const [whatIfResult, setWhatIfResult] = useState(null);
  const [whatIfLoading, setWhatIfLoading] = useState(false);
  const [compareResult, setCompareResult] = useState(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const [analysisMode, setAnalysisMode] = useState("perturb");
  const [sheetKey, setSheetKey] = useState(null);

  const [whatIfForm, setWhatIfForm] = useState({
    disabledGates: 1,
    extraServers: 1,
    staffingCut: 0,
    closedSection: "",
  });
  const [compareForm, setCompareForm] = useState({
    eventType: "nfl",
    attendance: 55000,
    weather: 30,
    transit: 50,
    serviceRateTier: "operational",
  });

  const [conversationId, setConversationId] = useState(null);
  const [chatMessages, setChatMessages] = useState(() => initialChatMessages(""));
  const [chatInput, setChatInput] = useState("");
  const [chatThinking, setChatThinking] = useState(false);

  // Persistence-backed features: scenario library, shareable run URLs.
  const [scenarioLibrary, setScenarioLibrary] = useState([]);
  const [lastRunId, setLastRunId] = useState(null);
  const { runId: routeRunId } = useParams();
  const navigate = useNavigate();
  const hydratedRunRef = useRef(null);

  const mainScrollRef = useRef(null);
  const previousVenueRef = useRef("");
  const activeScenarioKeyRef = useRef("");
  const autoStressKeyRef = useRef("");

  const selectedVenue = useMemo(
    () => venues.find((venue) => venue.venue_id === selectedVenueId) || null,
    [venues, selectedVenueId],
  );
  const selectedVenueDetail = venueDetails[selectedVenueId] || null;
  const selectedVenueName =
    selectedVenueDetail?.venue?.name || selectedVenue?.name || "Venue";
  const selectedCapacity = useMemo(
    () => resolveVenueCapacity(selectedVenue, selectedVenueDetail, form.eventType),
    [selectedVenue, selectedVenueDetail, form.eventType],
  );

  const summary = useMemo(
    () => getSimulationSummary(simulationResult),
    [simulationResult],
  );
  const graphNodes = useMemo(
    () => buildGraphNodes(simulationResult?.simulation?.node_metrics),
    [simulationResult],
  );
  const temporalSeries = useMemo(
    () => buildTemporalSeries(temporalResult, runConfig),
    [temporalResult, runConfig],
  );
  const stressRows = useMemo(
    () => buildStressRows(stressResult),
    [stressResult],
  );
  const tickerItems = useMemo(
    () => buildTickerItems(runConfig, simulationResult, stressResult, health),
    [runConfig, simulationResult, stressResult, health],
  );
  const promptSuggestions = useMemo(
    () => buildPromptSuggestions(runConfig, selectedVenueName),
    [runConfig, selectedVenueName],
  );

  useEffect(() => {
    let isActive = true;

    async function bootstrap() {
      setBootLoading(true);
      setErrorMessage("");

      try {
        // Load venues first. Do NOT use Promise.all for the whole boot — if
        // /specs or /health fails, we still need the venue list (Promise.all
        // used to fail the entire boot and left venues empty with no cards).
        let venuesResponse;
        try {
          venuesResponse = await getVenues();
        } catch (err) {
          if (isActive) {
            setErrorMessage(userFacingMessage(err));
          }
          return;
        }

        if (!isActive) {
          return;
        }

        const venueList = [...(venuesResponse.venues || [])].sort((left, right) =>
          left.name.localeCompare(right.name),
        );

        setVenues(venueList);
        if (venueList.length === 0) {
          setErrorMessage("The API returned no venues. Check the backend deployment and /venues.");
          return;
        }

        const preferredVenue =
          venueList.find((venue) => venue.venue_id === "allegiant_stadium") ||
          venueList[0] ||
          null;

        if (preferredVenue) {
          setSelectedVenueId(preferredVenue.venue_id);
          setForm((current) => ({
            ...current,
            attendance: recommendedAttendance(preferredVenue.capacity || 1000),
          }));
        }

        const [healthR, specsR, dataSourcesR, scenariosR] = await Promise.allSettled([
          getHealth(),
          getSpecs(),
          getDataSources(),
          listScenarios(),
        ]);

        if (!isActive) {
          return;
        }

        if (healthR.status === "fulfilled") {
          setHealth(healthR.value);
        }
        if (specsR.status === "fulfilled" && specsR.value?.engine) {
          setSpecs(specsR.value.engine);
        }
        if (dataSourcesR.status === "fulfilled") {
          setDataSources(dataSourcesR.value);
        } else {
          setDataSources(null);
        }
        if (scenariosR.status === "fulfilled" && scenariosR.value?.scenarios) {
          setScenarioLibrary(scenariosR.value.scenarios);
        } else {
          setScenarioLibrary([]);
        }

        const secondaryIssues = [healthR, specsR, scenariosR].filter((r) => r.status === "rejected");
        if (secondaryIssues.length > 0 && isActive) {
          const first = /** @type {PromiseRejectedResult} */ (secondaryIssues[0]);
          setErrorMessage(
            (prev) =>
              prev ||
              `Loaded venues; optional data failed: ${userFacingMessage(/** @type {Error} */ (first.reason))}`,
          );
        }
      } catch (error) {
        if (isActive) {
          setErrorMessage(userFacingMessage(error));
        }
      } finally {
        if (isActive) {
          setBootLoading(false);
        }
      }
    }

    bootstrap();

    return () => {
      isActive = false;
    };
  }, []);

  // ── Hydrate a shared run from /runs/:id ─────────────────────────────────
  // When the user lands directly on /runs/<uuid> we fetch the persisted run
  // from the backend and rebuild local state so every downstream panel
  // renders exactly as the original scenario. Guard against re-hydration
  // loops with a ref keyed on the run id.
  useEffect(() => {
    if (!routeRunId) return;
    if (hydratedRunRef.current === routeRunId) return;
    if (bootLoading) return; // wait until venues + scenarios are loaded

    let isActive = true;
    (async () => {
      try {
        const row = await getRun(routeRunId);
        if (!isActive || !row) return;
        hydratedRunRef.current = routeRunId;

        const req = row.request || {};
        const resp = row.response || {};

        // Rebuild the descriptor the UI uses to drive downstream calls.
        const scenarioDescriptor = {
          venue_id: req.venue_id,
          venue_name: resp.venue_name,
          attendance: req.attendance,
          event_type: req.event_type,
          event_date: req.event_date,
          event_time: req.event_time,
          weather_factor: resp.parameters?.weather_factor ?? req.weather_factor,
          transit_factor: resp.parameters?.transit_factor ?? req.transit_factor,
          service_rate_tier: resp.parameters?.service_rate_tier || req.service_rate_tier || "operational",
          event_duration_hours: 3,
        };

        setSelectedVenueId(req.venue_id || "");
        setForm((current) => ({
          ...current,
          eventType: req.event_type || current.eventType,
          attendance: req.attendance || current.attendance,
          eventDate: req.event_date || current.eventDate,
          eventTime: req.event_time || current.eventTime,
          factorMode: (req.weather_factor != null || req.transit_factor != null) ? "manual" : current.factorMode,
          weather: req.weather_factor != null ? Math.round(req.weather_factor * 100) : current.weather,
          transit: req.transit_factor != null ? Math.round(req.transit_factor * 100) : current.transit,
          serviceRateTier: scenarioDescriptor.service_rate_tier,
        }));
        setRunConfig(scenarioDescriptor);
        setSimulationResult(resp);
        setTemporalResult(resp.temporal ? { temporal: resp.temporal, parameters: resp.parameters } : null);
        setLastRunId(row.id);
        setPhase("results");
      } catch (error) {
        if (isActive) {
          setErrorMessage(`Could not load shared run: ${error.message}`);
        }
      }
    })();

    return () => {
      isActive = false;
    };
  }, [routeRunId, bootLoading]);

  // ── Load a curated scenario from the gallery strip ──────────────────────
  function loadScenarioFromLibrary(scenario) {
    if (!scenario || !scenario.request_json) return;
    const req = scenario.request_json;
    // Clear the /runs/:id path if we came from one so the URL reflects the
    // fact that we're about to run a fresh simulation, not replay a saved one.
    if (routeRunId) navigate("/", { replace: true });
    hydratedRunRef.current = null;
    setSelectedVenueId(req.venue_id || "");
    setForm((current) => ({
      ...current,
      eventType: req.event_type || current.eventType,
      attendance: req.attendance ?? current.attendance,
      eventDate: req.event_date || "",
      eventTime: req.event_time || current.eventTime,
      serviceRateTier: req.service_rate_tier || "operational",
      factorMode:
        req.weather_factor != null || req.transit_factor != null ? "manual" : "auto",
      weather: req.weather_factor != null ? Math.round(req.weather_factor * 100) : current.weather,
      transit: req.transit_factor != null ? Math.round(req.transit_factor * 100) : current.transit,
    }));
    setPhase("setup");
    setLastRunId(null);
  }

  useEffect(() => {
    if (!selectedVenueId || venueDetails[selectedVenueId]) {
      return;
    }

    let isActive = true;

    getVenue(selectedVenueId)
      .then((detail) => {
        if (!isActive) {
          return;
        }
        setVenueDetails((current) => ({
          ...current,
          [selectedVenueId]: detail,
        }));
      })
      .catch((error) => {
        if (isActive) {
          setErrorMessage(error.message);
        }
      });

    return () => {
      isActive = false;
    };
  }, [selectedVenueId, venueDetails]);

  useEffect(() => {
    if (!selectedVenueId || !selectedCapacity) {
      return;
    }

    setForm((current) => {
      if (previousVenueRef.current !== selectedVenueId) {
        previousVenueRef.current = selectedVenueId;
        return {
          ...current,
          attendance: recommendedAttendance(selectedCapacity),
        };
      }

      const clampedAttendance = clamp(current.attendance, 100, selectedCapacity);
      return clampedAttendance === current.attendance
        ? current
        : { ...current, attendance: roundAttendance(clampedAttendance) };
    });
  }, [selectedCapacity, selectedVenueId]);

  useEffect(() => {
    if (!simulationResult || !runConfig) {
      return;
    }

    const scenarioKey = buildScenarioKey(runConfig);
    if (autoStressKeyRef.current === scenarioKey) {
      return;
    }

    autoStressKeyRef.current = scenarioKey;
    let isActive = true;
    setStressLoading(true);

    stressTest(buildStressPayload(runConfig))
      .then((result) => {
        if (!isActive || activeScenarioKeyRef.current !== scenarioKey) {
          return;
        }
        setStressResult(result);
      })
      .catch(() => {})
      .finally(() => {
        if (isActive && activeScenarioKeyRef.current === scenarioKey) {
          setStressLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [runConfig, simulationResult]);

  async function handleRunSimulation() {
    if (!selectedVenueId) {
      setErrorMessage("Select a venue before running a simulation.");
      return;
    }

    setErrorMessage("");

    try {
      const scenarioPayload = buildScenarioPayload(selectedVenueId, form);
      const scenarioDescriptor = {
        ...scenarioPayload,
        venue_name: selectedVenueName,
        factorMode: form.factorMode,
        weather_display: form.weather,
        transit_display: form.transit,
        event_duration_hours: 3,
        service_rate_tier: form.serviceRateTier,
      };

      const scenarioKey = buildScenarioKey(scenarioDescriptor);
      activeScenarioKeyRef.current = scenarioKey;
      autoStressKeyRef.current = "";

      setPhase("running");
      setRunConfig(scenarioDescriptor);
      setSimulationResult(null);
      setTemporalResult(null);
      setStressResult(null);
      setWhatIfResult(null);
      setCompareResult(null);
      setAnalysisMode("perturb");
      setSheetKey(null);
      setLastRunId(null);
      setWhatIfForm(buildInitialWhatIfForm(selectedVenueDetail));
      setCompareForm(buildInitialCompareForm(scenarioDescriptor));
      resetChatState(selectedVenueName, setChatMessages, setConversationId, conversationId);

      const [simulationResponse, temporalResponse] = await Promise.all([
        simulate(scenarioPayload),
        simulateTemporal({ ...scenarioPayload, mode: "fast" }),
      ]);

      if (activeScenarioKeyRef.current !== scenarioKey) {
        return;
      }

      const resolvedConfig = {
        ...scenarioDescriptor,
        venue_id: simulationResponse.venue_id,
        venue_name: simulationResponse.venue_name,
        attendance: simulationResponse.parameters?.attendance || scenarioPayload.attendance,
        event_type: simulationResponse.parameters?.event_type || scenarioPayload.event_type,
        weather_factor:
          simulationResponse.parameters?.weather_factor ?? scenarioPayload.weather_factor,
        transit_factor:
          simulationResponse.parameters?.transit_factor ?? scenarioPayload.transit_factor,
        event_duration_hours:
          temporalResponse.parameters?.event_duration_hours ||
          scenarioDescriptor.event_duration_hours,
      };

      setRunConfig(resolvedConfig);
      setSimulationResult(simulationResponse);
      setTemporalResult(temporalResponse);
      setPhase("results");
      if (simulationResponse.run_id) {
        setLastRunId(simulationResponse.run_id);
        // Reflect the shareable URL in the browser address bar without
        // navigating away or re-mounting components.
        try {
          window.history.replaceState(
            window.history.state,
            "",
            `/runs/${simulationResponse.run_id}`,
          );
        } catch {
          // history.replaceState is not critical; fail quiet.
        }
      }
      setChatMessages(initialChatMessages(simulationResponse.venue_name));
      setWhatIfForm(buildInitialWhatIfForm(selectedVenueDetail));
      setCompareForm(buildInitialCompareForm(resolvedConfig));

      requestAnimationFrame(() => {
        mainScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      });
    } catch (error) {
      setErrorMessage(userFacingMessage(error) || "Simulation failed");
      setPhase("setup");
    }
  }

  async function handleStressRerun() {
    if (!runConfig) {
      return;
    }

    setStressLoading(true);
    setErrorMessage("");

    try {
      const result = await stressTest(buildStressPayload(runConfig));
      setStressResult(result);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setStressLoading(false);
    }
  }

  async function handleWhatIfRun() {
    if (!runConfig) {
      return;
    }

    const changes = buildWhatIfChanges(
      whatIfForm,
      selectedVenueDetail?.graph_summary?.entry_nodes,
    );

    if (!Object.keys(changes).length) {
      setErrorMessage("Select at least one perturbation before running what-if analysis.");
      return;
    }

    setWhatIfLoading(true);
    setErrorMessage("");

    try {
      const result = await whatIf({
        ...buildScenarioPayloadFromRunConfig(runConfig),
        changes,
      });
      // Snapshot the form used for the run so the result panel can surface
      // exactly what was perturbed without being confused if the user
      // moves a slider after running.
      setWhatIfResult({ ...result, _applied: { ...whatIfForm, changes } });
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setWhatIfLoading(false);
    }
  }

  async function handleCompareRun() {
    if (!runConfig) {
      return;
    }

    setCompareLoading(true);
    setErrorMessage("");

    const base = buildScenarioPayloadFromRunConfig(runConfig);
    const modified = {
      ...base,
      attendance: compareForm.attendance,
      event_type: compareForm.eventType,
      weather_factor: compareForm.weather / 100,
      transit_factor: compareForm.transit / 100,
      service_rate_tier: compareForm.serviceRateTier,
    };

    try {
      const result = await compareScenarios({
        venue_id: runConfig.venue_id,
        base,
        modified,
      });
      setCompareResult(result);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setCompareLoading(false);
    }
  }

  async function handleSendChat(submittedText) {
    const text = submittedText.trim();
    if (!text || chatThinking) {
      return;
    }

    setChatThinking(true);
    setChatInput("");
    setErrorMessage("");
    setChatMessages((current) => [...current, { role: "user", text }]);

    try {
      const response = await chatRequest({
        message: text,
        conversation_id: conversationId || null,
        ...(runConfig ? { scenario: buildChatScenarioContext(runConfig) } : {}),
      });

      setConversationId(response.conversation_id || null);

      const toolLines = [
        ...(response.tool_calls_made || []).map(
          (tool) => CHAT_TOOL_LABELS[tool] || tool.replaceAll("_", " "),
        ),
        ...(response.web_searches || []).map((query) =>
          `Searched: ${typeof query === "string" ? query : query?.query || "web"}`,
        ),
      ];

      if (toolLines.length > 0) {
        setChatMessages((current) => [...current, { role: "tool", items: toolLines }]);
      }

      applyChatResults(response.simulation_results || [], {
        setSelectedVenueId,
        setRunConfig,
        setSimulationResult,
        setTemporalResult,
        setStressResult,
        setWhatIfResult,
        setPhase,
      });

      setChatMessages((current) => [
        ...current,
        {
          role: "assistant",
          text: response.response || "No response returned by the intelligence layer.",
        },
      ]);
    } catch (error) {
      const message = `${error.message}. Ensure the backend is running and ANTHROPIC_API_KEY is configured for /chat.`;
      setChatMessages((current) => [
        ...current,
        {
          role: "assistant",
          text: message,
          error: true,
        },
      ]);
    } finally {
      setChatThinking(false);
    }
  }

  function handleNewRun() {
    setPhase("setup");
    setSimulationResult(null);
    setTemporalResult(null);
    setStressResult(null);
    setWhatIfResult(null);
    setCompareResult(null);
    setRunConfig(null);
    setSheetKey(null);
    setAnalysisMode("perturb");
    autoStressKeyRef.current = "";
    activeScenarioKeyRef.current = "";
    resetChatState(selectedVenueName, setChatMessages, setConversationId, conversationId);
  }

  function handleNav(targetId) {
    const node = document.getElementById(targetId);
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  if (bootLoading) {
    return (
      <div className="app">
        <Header onNav={handleNav} health={health} bootComplete={!bootLoading} />
        <div className="loading-screen">
          <div className="loading-card">
            <div className="t-label accent">Boot Sequence</div>
            <div className="loading-title">Loading venue models and engine specs.</div>
            <div className="loading-sub">FastAPI, Monte Carlo engine, and Claude-backed chat are being synchronized.</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <Header onNav={handleNav} health={health} bootComplete={!bootLoading} />
      {errorMessage ? <ErrorStrip message={errorMessage} onDismiss={() => setErrorMessage("")} /> : null}

      {phase === "setup" ? (
        <SetupScreen
          form={form}
          onFormChange={setForm}
          venues={venues}
          venueDetails={venueDetails}
          selectedVenueId={selectedVenueId}
          onSelectVenue={setSelectedVenueId}
          capacity={selectedCapacity}
          onRun={handleRunSimulation}
          scenarios={scenarioLibrary}
          onLoadScenario={loadScenarioFromLibrary}
        />
      ) : null}

      {phase === "running" ? (
        <RunningOverlay config={runConfig} />
      ) : null}

      {phase === "results" ? (
        <>
          <Ticker items={tickerItems} />
          <div className="main-scroll" ref={mainScrollRef}>
            <RunBar
              config={runConfig}
              summary={summary}
              onNewRun={handleNewRun}
            />

            <Section
              id="results"
              idx="§01 · OUTPUT"
              title="Simulation result"
              desc="Real API-backed Monte Carlo output. Click any metric for the derivation panel."
            >
              <div className="metric-grid metric-grid-main">
                <MetricCard
                  label="Expected Wait"
                  value={formatNumber(summary.waitMean, 1)}
                  unit="min"
                  sub={`P10 ${formatNumber(summary.waitP10, 1)} · P90 ${formatNumber(summary.waitP90, 1)}`}
                  large
                  onClick={() => setSheetKey("wait")}
                />
                <MetricCard
                  label="HES · Experience"
                  value={formatNumber(summary.hes, 1)}
                  sub={`Grade ${summary.hesGrade}`}
                  valueTone={summary.hes >= 70 ? "ok" : summary.hes >= 55 ? "warn" : "danger"}
                  onClick={() => setSheetKey("hes")}
                />
                <MetricCard
                  label="Safety Risk"
                  value={formatNumber(summary.safetyScore, 0)}
                  unit="/100"
                  sub={summary.safetyLabel}
                  valueTone={safetyTone(summary.safetyLabel)}
                  onClick={() => setSheetKey("safety")}
                />
                <MetricCard
                  label="Revenue Impact"
                  value={formatCurrency(summary.revenueImpact)}
                  sub="current event + future demand at risk"
                  onClick={() => setSheetKey("revenue")}
                />
              </div>

              <div className="section-stack">
                <div className="div-label">Recommendations · Ranked By Impact</div>
                <RecommendationsList
                  recommendations={simulationResult?.metrics?.recommendations || []}
                />
              </div>
            </Section>

            <Section
              id="network"
              idx="§02 · NETWORK"
              title="Queueing network"
              desc="Actual node metrics from the backend solver, laid out in the supplied command-center view."
            >
              <NetworkGraph nodes={graphNodes} />
              <div className="metric-grid metric-grid-mini">
                <MetricMini
                  label="Bottleneck"
                  value={humanizeNodeId(simulationResult?.metrics?.operational?.bottleneck?.node)}
                  sub={`${formatPercent(simulationResult?.metrics?.operational?.bottleneck?.utilization, 0)} util`}
                />
                <MetricMini
                  label="Worst LOS"
                  value={simulationResult?.simulation?.worst_fruin_los || "—"}
                  sub="Fruin crowding grade"
                />
                <MetricMini
                  label="Unstable Nodes"
                  value={`${formatNumber(simulationResult?.simulation?.unstable_node_pct || 0, 0)}%`}
                  sub="share of unstable queues"
                />
                <MetricMini
                  label="Solve Time"
                  value={formatMilliseconds(simulationResult?.computation_time_ms)}
                  sub={`${simulationResult?.simulation?.n_simulations || 0} trials`}
                />
              </div>
            </Section>

            <Section
              id="temporal"
              idx="§03 · LIFECYCLE"
              title="Arrival / egress curve"
              desc="Temporal response from `/simulate/temporal`, aggregated into a wait and arrival view."
            >
              <TemporalChart
                series={temporalSeries}
                summary={temporalResult?.temporal}
              />
            </Section>

            <Section
              id="stress"
              idx="§04 · STRESS"
              title="Stress envelope"
              desc="Six backend stress scenarios, collapsed into a resilience panel for the active run."
            >
              <StressPanel
                rows={stressRows}
                loading={stressLoading}
                resilienceScore={stressResult?.resilience_score}
                mostVulnerable={stressResult?.most_vulnerable}
                onRerun={handleStressRerun}
              />
            </Section>

            <Section
              id="whatif"
              idx="§05 · WHAT-IF"
              title="What-if and compare"
              desc="Perturb the current scenario with the real backend or run a direct scenario comparison."
            >
              <div className="analysis-toggle">
                <button
                  className={`tweak-opt ${analysisMode === "perturb" ? "active" : ""}`}
                  onClick={() => setAnalysisMode("perturb")}
                >
                  Perturbation
                </button>
                <button
                  className={`tweak-opt ${analysisMode === "compare" ? "active" : ""}`}
                  onClick={() => setAnalysisMode("compare")}
                >
                  Direct Compare
                </button>
              </div>

              {analysisMode === "perturb" ? (
                <WhatIfPanel
                  form={whatIfForm}
                  onChange={setWhatIfForm}
                  loading={whatIfLoading}
                  graphSummary={selectedVenueDetail?.graph_summary}
                  attendance={runConfig?.attendance}
                  eventType={runConfig?.event_type}
                  onRun={handleWhatIfRun}
                  result={whatIfResult}
                />
              ) : (
                <ComparePanel
                  form={compareForm}
                  onChange={setCompareForm}
                  baseConfig={runConfig}
                  capacity={resolveVenueCapacity(selectedVenue, selectedVenueDetail, compareForm.eventType)}
                  loading={compareLoading}
                  onRun={handleCompareRun}
                  result={compareResult}
                />
              )}
            </Section>

            <Section
              id="chat"
              idx="§06 · ASK"
              title="Ask"
              desc="The chat console calls `/api/chat`, which uses the backend Claude tool loop and the current scenario context."
            >
              <ChatConsole
                messages={chatMessages}
                thinking={chatThinking}
                input={chatInput}
                onInputChange={setChatInput}
                onSubmit={handleSendChat}
                prompts={promptSuggestions}
              />
            </Section>

            <Section
              id="math"
              idx="§07 · MATH"
              title="The math"
              desc="Operational metrics plus engine methodology and limitations pulled from the live `/specs` endpoint."
            >
              <MathPanel
                simulationResult={simulationResult}
                temporalResult={temporalResult}
                specs={specs}
                dataSources={dataSources}
              />
            </Section>

            <footer className="footer">
              <div>
                <div className="footer-wordmark">Metis</div>
                <div className="footer-copy">
                  Decision intelligence for high-density venue operations in Las Vegas.
                </div>
              </div>
              <div className="footer-meta">
                <div className="t-label-sm">Live Stack</div>
                <div>FastAPI · React · Anthropic Claude via backend</div>
              </div>
            </footer>
          </div>
        </>
      ) : null}

      <Sheet
        sheetKey={sheetKey}
        onClose={() => setSheetKey(null)}
        simulationResult={simulationResult}
        temporalResult={temporalResult}
      />
    </div>
  );
}

function Header({ onNav, health, bootComplete }) {
  const [timestamp, setTimestamp] = useState(() => formatUtcClock(new Date()));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTimestamp(formatUtcClock(new Date()));
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const engineLine = (() => {
    if (!bootComplete) {
      return "Loading engine…";
    }
    if (health?.status === "operational") {
      return "Engine Online";
    }
    if (health) {
      return "Engine Syncing";
    }
    return "API offline (fix CORS + VITE_API_URL)";
  })();

  return (
    <header className="header">
      <div className="wordmark">
        <span className="wordmark-main">Metis</span>
        <span className="wordmark-sub">Decision Intelligence · v2.4</span>
      </div>

      <nav className="header-nav">
        {SECTION_NAV.map((item) => (
          <button key={item.id} className="header-link" onClick={() => onNav(item.id)}>
            {item.label}
          </button>
        ))}
      </nav>

      <div className="header-status">
        <div className="s-item">
          <span className="dot acc" />
          <span>{engineLine}</span>
        </div>
        <div className="s-item sep">|</div>
        <div className="s-item">{timestamp}</div>
      </div>
    </header>
  );
}

function Ticker({ items }) {
  const looped = [...items, ...items];

  return (
    <div className="ticker">
      <div className="ticker-track">
        {looped.map((item, index) => (
          <span className="ticker-item" key={`${item.label}-${index}`}>
            <span className={`dot ${item.tone || "acc"}`} />
            <span>{item.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function ErrorStrip({ message, onDismiss }) {
  return (
    <div className="error-strip">
      <span className="dot danger" />
      <span>{userFacingMessage(message)}</span>
      <button className="error-dismiss" onClick={onDismiss}>
        Dismiss
      </button>
    </div>
  );
}

function SetupScreen({
  form,
  onFormChange,
  venues,
  venueDetails,
  selectedVenueId,
  onSelectVenue,
  capacity,
  onRun,
  scenarios = [],
  onLoadScenario,
}) {
  const selectedVenue = venues.find((venue) => venue.venue_id === selectedVenueId) || null;

  return (
    <div className="setup-screen">
      <div className="setup-left">
        <div>
          <div className="setup-kicker">Decision Intelligence · Venue Operations</div>
          <h1 className="setup-title">
            Describe a scenario.
            <br />
            <span className="accent-copy">Get an answer.</span>
          </h1>
          <div className="setup-sub">
            Configure a live venue scenario and run the real queueing-network backend.
            The frontend now mirrors the supplied command-center layout while preserving
            wait, safety, revenue, temporal, what-if, stress, and Claude-backed chat flows.
          </div>
        </div>

        {scenarios.length > 0 ? (
          <ScenarioLibraryStrip scenarios={scenarios} onLoad={onLoadScenario} />
        ) : null}

        <div>
          <div className="setup-meta">
            <div className="setup-meta-item">
              <div className="k">Trials / eval</div>
              <div className="v">1,000</div>
            </div>
            <div className="setup-meta-item">
              <div className="k">Network nodes</div>
              <div className="v">{venueDetails[selectedVenueId]?.graph_summary?.total_nodes || "—"}</div>
            </div>
            <div className="setup-meta-item">
              <div className="k">Solve time</div>
              <div className="v">~1.8s</div>
            </div>
          </div>
          <div className="setup-note">
            Grounded in DHS · Fruin HCM6 · Erlang-C · Allen-Cunneen
          </div>
        </div>
      </div>

      <div className="setup-right">
        <div className="setup-field">
          <div className="setup-field-label">
            <span>Venue</span>
            <span className="setup-field-val">{selectedVenue?.name || "Select a venue"}</span>
          </div>
          <div className="venue-select">
            {venues.length === 0 ? (
              <div className="venue-empty">
                No venues loaded from the API. If an error is shown in the red strip above, fix the API
                URL (Vercel <code className="inline-code">VITE_API_URL</code>) and Railway CORS for this
                site, then hard-refresh.
              </div>
            ) : null}
            {venues.map((venue) => {
              const detail = venueDetails[venue.venue_id];
              const gates =
                detail?.venue?.infrastructure?.gates?.count ||
                detail?.graph_summary?.entry_nodes ||
                "—";
              const nodes = detail?.graph_summary?.total_nodes || "—";
              const parking = detail?.venue?.infrastructure?.parking_capacity?.value;
              const corridor =
                detail?.venue?.location?.corridor ||
                venue.location?.address ||
                slugToTitle(venue.venue_id);

              return (
                <button
                  type="button"
                  key={venue.venue_id}
                  className={`venue-opt ${selectedVenueId === venue.venue_id ? "active" : ""}`}
                  onClick={() => onSelectVenue(venue.venue_id)}
                >
                  <div className="v-row">
                    <span className="vn">{venue.name}</span>
                    <span className="vm">{formatNumber(venue.capacity, 0)}</span>
                  </div>
                  <div className="v-meta">
                    <span className="v-corr">{corridor}</span>
                    <span className="v-infra">
                      <span>{gates}g</span>
                      <span>{nodes}n</span>
                      <span>{parking ? `${formatCompactNumber(parking)} park` : "shared park"}</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="setup-field">
          <div className="setup-field-label">
            <span>Event type</span>
            <span className="setup-field-val">{eventName(form.eventType)}</span>
          </div>
          <div className="event-grid event-grid-wide">
            {EVENT_OPTIONS.map((option) => (
              <button
                type="button"
                key={option.id}
                className={`event-opt ${form.eventType === option.id ? "active" : ""}`}
                onClick={() =>
                  onFormChange((current) => ({
                    ...current,
                    eventType: option.id,
                  }))
                }
              >
                <div className="en">{option.name}</div>
                <div className="ed">{option.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="setup-field">
          <div className="setup-field-label">
            <span>Attendance</span>
            <span className="setup-field-val">
              {formatNumber(form.attendance, 0)} · {formatNumber((form.attendance / Math.max(capacity || 1, 1)) * 100, 0)}% of capacity
            </span>
          </div>
          <input
            className="slider"
            type="range"
            min={Math.max(100, roundAttendance((capacity || 1000) * 0.2))}
            max={Math.max(100, capacity || 1000)}
            step={500}
            value={Math.min(form.attendance, capacity || form.attendance)}
            onChange={(event) =>
              onFormChange((current) => ({
                ...current,
                attendance: Number(event.target.value),
              }))
            }
          />
        </div>

        <div className="setup-field">
          <div className="setup-field-label">
            <span>Factor mode</span>
            <span className="setup-field-val">{form.factorMode === "manual" ? "Manual sliders" : "Auto from date"}</span>
          </div>
          <div className="tweak-options">
            <button
              type="button"
              className={`tweak-opt ${form.factorMode === "manual" ? "active" : ""}`}
              onClick={() =>
                onFormChange((current) => ({
                  ...current,
                  factorMode: "manual",
                }))
              }
            >
              Manual
            </button>
            <button
              type="button"
              className={`tweak-opt ${form.factorMode === "auto" ? "active" : ""}`}
              onClick={() =>
                onFormChange((current) => ({
                  ...current,
                  factorMode: "auto",
                }))
              }
            >
              Auto forecast / traffic
            </button>
          </div>
        </div>

        {form.factorMode === "manual" ? (
          <>
            <div className="setup-field">
              <div className="setup-field-label">
                <span>Weather severity</span>
                <span className="setup-field-val">{weatherDescriptor(form.weather)} · idx {form.weather}</span>
              </div>
              <input
                className="slider"
                type="range"
                min={0}
                max={100}
                step={1}
                value={form.weather}
                onChange={(event) =>
                  onFormChange((current) => ({
                    ...current,
                    weather: Number(event.target.value),
                  }))
                }
              />
            </div>

            <div className="setup-field">
              <div className="setup-field-label">
                <span>Transit quality</span>
                <span className="setup-field-val">{transitDescriptor(form.transit)} · idx {form.transit}</span>
              </div>
              <input
                className="slider"
                type="range"
                min={0}
                max={100}
                step={1}
                value={form.transit}
                onChange={(event) =>
                  onFormChange((current) => ({
                    ...current,
                    transit: Number(event.target.value),
                  }))
                }
              />
            </div>
          </>
        ) : (
          <div className="setup-date-grid">
            <label className="setup-date-field">
              <span className="t-label-sm">Event date</span>
              <input
                className="input"
                type="date"
                value={form.eventDate}
                onChange={(event) =>
                  onFormChange((current) => ({
                    ...current,
                    eventDate: event.target.value,
                  }))
                }
              />
            </label>
            <label className="setup-date-field">
              <span className="t-label-sm">Event time</span>
              <input
                className="input"
                type="time"
                value={form.eventTime}
                onChange={(event) =>
                  onFormChange((current) => ({
                    ...current,
                    eventTime: event.target.value,
                  }))
                }
              />
            </label>
          </div>
        )}

        <div className="setup-field">
          <div className="setup-field-label">
            <span>Service rate model</span>
            <span className="setup-field-val">{form.serviceRateTier}</span>
          </div>
          <div className="tweak-options">
            <button
              type="button"
              className={`tweak-opt ${form.serviceRateTier === "operational" ? "active" : ""}`}
              onClick={() =>
                onFormChange((current) => ({
                  ...current,
                  serviceRateTier: "operational",
                }))
              }
            >
              Operational
            </button>
            <button
              type="button"
              className={`tweak-opt ${form.serviceRateTier === "literature" ? "active" : ""}`}
              onClick={() =>
                onFormChange((current) => ({
                  ...current,
                  serviceRateTier: "literature",
                }))
              }
            >
              Literature
            </button>
          </div>
        </div>

        <button type="button" className="run-btn" onClick={onRun}>
          <span>▸ Run simulation</span>
          <span className="run-meta">Monte Carlo · temporal · chat-ready</span>
        </button>
      </div>
    </div>
  );
}

function RunningOverlay({ config }) {
  const [stepIndex, setStepIndex] = useState(0);
  const steps = [
    "Loading venue topology",
    "Resolving weather and traffic factors",
    "Running Monte Carlo network snapshot",
    "Solving temporal lifecycle model",
    "Computing HES · safety · revenue",
    "Formatting recommendations and graph metrics",
  ];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setStepIndex((current) => Math.min(current + 1, steps.length - 1));
    }, 260);
    return () => window.clearInterval(timer);
  }, [steps.length]);

  return (
    <div className="running-shell">
      <div className="running-card">
        <div className="t-label accent">Simulating</div>
        <div className="running-title">
          {config?.venue_name || "Selected venue"}
          <br />
          <span>{eventName(config?.event_type)} · {formatNumber(config?.attendance, 0)} attendance</span>
        </div>
        <div className="panel">
          <div className="panel-head panel-head-acc">
            <span>Live execution</span>
            <span>API · network · temporal</span>
          </div>
          <div className="running-steps">
            {steps.map((step, index) => (
              <div
                key={step}
                className={`running-step ${index < stepIndex ? "complete" : ""} ${index === stepIndex ? "active" : ""}`}
              >
                <span>{index < stepIndex ? "✓" : index === stepIndex ? "▸" : "·"}</span>
                <span>{step}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function RunBar({ config, summary, onNewRun }) {
  return (
    <div className="run-bar">
      <div className="run-bar-label">Run</div>
      <div className="run-bar-chip">
        <span className="k">venue</span>
        <span className="v">{config?.venue_name}</span>
      </div>
      <div className="run-bar-chip">
        <span className="k">event</span>
        <span className="v">{eventName(config?.event_type)}</span>
      </div>
      <div className="run-bar-chip">
        <span className="k">attendance</span>
        <span className="v">{formatNumber(config?.attendance, 0)}</span>
      </div>
      <div className="run-bar-chip">
        <span className="k">weather</span>
        <span className="v">{config?.weather_factor != null ? formatNumber(config.weather_factor * 100, 0) : "auto"}</span>
      </div>
      <div className="run-bar-chip">
        <span className="k">transit</span>
        <span className="v">{config?.transit_factor != null ? formatNumber(config.transit_factor * 100, 0) : "auto"}</span>
      </div>
      {summary?.nTrials ? (
        <div className="run-bar-chip">
          <span className="k">trials</span>
          <span className="v">{formatNumber(summary.nTrials, 0)}</span>
        </div>
      ) : null}
      {summary?.arrivalWindow ? (
        <div className="run-bar-chip">
          <span className="k">window</span>
          <span className="v">{formatNumber(summary.arrivalWindow, 1)}h</span>
        </div>
      ) : null}
      <div className="run-status">
        <span className="dot acc" />
        <span>Simulation complete · {formatMilliseconds(summary.computeMs)}</span>
      </div>
      <button className="btn btn-ghost" onClick={onNewRun}>
        ◂ New run
      </button>
    </div>
  );
}

function Section({ id, idx, title, desc, children }) {
  return (
    <section id={id} className="section">
      <div className="section-head">
        <div>
          <div className="section-idx">{idx}</div>
          <div className="section-title">{title}</div>
        </div>
        <div className="section-desc">{desc}</div>
      </div>
      {children}
    </section>
  );
}

function ScenarioLibraryStrip({ scenarios, onLoad }) {
  return (
    <div className="scenario-strip">
      <div className="scenario-strip-head">
        <div className="scenario-strip-kicker">Canonical Scenarios</div>
        <div className="scenario-strip-sub">
          One-click presets sourced from documented Las Vegas events. Each card
          loads the full scenario configuration; you still press Run to simulate.
        </div>
      </div>
      <div className="scenario-strip-grid">
        {scenarios.map((s) => (
          <button
            key={s.slug}
            type="button"
            className="scenario-card"
            onClick={() => onLoad(s)}
            title={s.description || s.name}
          >
            <div className="scenario-card-name">{s.name}</div>
            <div className="scenario-card-meta">
              {eventName(s.request_json?.event_type)} ·{" "}
              {formatNumber(s.request_json?.attendance, 0)} attendance
            </div>
            {s.description ? (
              <div className="scenario-card-desc">{s.description}</div>
            ) : null}
          </button>
        ))}
      </div>
    </div>
  );
}

function MetricCard({ label, value, unit, sub, large, valueTone, onClick }) {
  return (
    <button className="metric-clickable" onClick={onClick}>
      <div className="t-label">{label}</div>
      <div className={`metric-value-row ${large ? "large" : ""}`}>
        <span className={`metric-big ${valueTone || ""}`}>{value ?? "—"}</span>
        {unit ? <span className="metric-unit">{unit}</span> : null}
      </div>
      <div className="metric-subcopy">{sub}</div>
    </button>
  );
}

function MetricMini({ label, value, sub }) {
  return (
    <div className="metric-mini">
      <div className="t-label-sm">{label}</div>
      <div className="metric-mini-value">{value || "—"}</div>
      <div className="metric-mini-sub">{sub}</div>
    </div>
  );
}

function RecommendationsList({ recommendations }) {
  if (!recommendations.length) {
    return (
      <div className="panel panel-empty">
        No ranked recommendations returned for this scenario.
      </div>
    );
  }

  return (
    <div className="recommendations">
      {recommendations.map((recommendation) => (
        <div className="recommendation-row" key={`${recommendation.priority}-${recommendation.action}`}>
          <div className="recommendation-rank">{String(recommendation.priority).padStart(2, "0")}</div>
          <div className={`recommendation-cat ${toneForRecommendation(recommendation.category)}`}>
            {recommendation.category}
          </div>
          <div className="recommendation-action">{recommendation.action}</div>
          <div className="recommendation-impact">{recommendation.expected_impact}</div>
        </div>
      ))}
    </div>
  );
}

function NetworkGraph({ nodes }) {
  const [hovered, setHovered] = useState(null);
  const width = 980;
  const height = 520;
  const positions = useMemo(() => buildGraphPositions(nodes, width, height), [nodes]);
  const edges = useMemo(() => buildGraphEdges(nodes), [nodes]);

  if (!nodes.length) {
    return <div className="panel empty-viz">Awaiting simulation output</div>;
  }

  return (
    <div className="network-shell">
      <svg viewBox={`0 0 ${width} ${height}`} className="network-svg">
        {[...Array(8)].map((_, index) => (
          <line
            key={`grid-v-${index}`}
            x1={(index * width) / 8}
            y1="0"
            x2={(index * width) / 8}
            y2={height}
            stroke="var(--line-0)"
            strokeWidth="0.6"
          />
        ))}
        {[...Array(6)].map((_, index) => (
          <line
            key={`grid-h-${index}`}
            x1="0"
            y1={(index * height) / 6}
            x2={width}
            y2={(index * height) / 6}
            stroke="var(--line-0)"
            strokeWidth="0.6"
          />
        ))}

        {["ENTRY", "SECURITY", "FLOW", "SEATING", "EGRESS"].map((label, index) => (
          <text
            key={label}
            x={[90, 230, 440, 620, 875][index]}
            y="24"
            textAnchor="middle"
            fontSize="10"
            fill="var(--fg-3)"
            letterSpacing="2"
          >
            {label}
          </text>
        ))}

        {edges.map((edge) => {
          const start = positions[edge[0]];
          const end = positions[edge[1]];
          if (!start || !end) {
            return null;
          }
          return (
            <line
              key={`${edge[0]}-${edge[1]}`}
              x1={start.x}
              y1={start.y}
              x2={end.x}
              y2={end.y}
              stroke="var(--line-2)"
              strokeWidth="0.8"
              opacity="0.38"
            />
          );
        })}

        {nodes.map((node) => {
          const position = positions[node.id];
          if (!position) {
            return null;
          }

          return (
            <g
              key={node.id}
              onMouseEnter={() => setHovered(node)}
              onMouseLeave={() => setHovered(null)}
            >
              {node.utilization > 0.72 ? (
                <circle
                  cx={position.x}
                  cy={position.y}
                  r={nodeRadius(node) + 8}
                  fill={nodeColor(node)}
                  opacity="0.14"
                >
                  <animate
                    attributeName="r"
                    values={`${nodeRadius(node) + 6};${nodeRadius(node) + 11};${nodeRadius(node) + 6}`}
                    dur="2s"
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="opacity"
                    values="0.16;0.02;0.16"
                    dur="2s"
                    repeatCount="indefinite"
                  />
                </circle>
              ) : null}

              <circle
                cx={position.x}
                cy={position.y}
                r={nodeRadius(node)}
                fill={nodeColor(node)}
                stroke="var(--bg-0)"
                strokeWidth="1.2"
              />
              <text
                x={position.x}
                y={position.y + nodeRadius(node) + 13}
                textAnchor="middle"
                fontSize="8.8"
                fill="var(--fg-3)"
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>

      {hovered ? (
        <div className="graph-tooltip">
          <div className="t-label-sm accent">{hovered.label}</div>
          <div className="graph-tooltip-grid">
            <div>
              <span className="muted">Type</span>
              <span>{hovered.type}</span>
            </div>
            <div>
              <span className="muted">Util</span>
              <span>{formatPercent(hovered.utilization, 0)}</span>
            </div>
            <div>
              <span className="muted">Wait</span>
              <span>{formatNumber(hovered.waitMean, 1)}m</span>
            </div>
            <div>
              <span className="muted">LOS</span>
              <span>{hovered.los || "—"}</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function TemporalChart({ series, summary }) {
  const width = 1200;
  const height = 320;
  const pad = { left: 52, right: 30, top: 26, bottom: 34 };
  const maxWait = Math.max(30, ...series.map((point) => point.wait));
  const maxArrival = Math.max(1, ...series.map((point) => point.arrival));

  const xFor = (index) =>
    pad.left + (index / Math.max(series.length - 1, 1)) * (width - pad.left - pad.right);
  const yFor = (value, max) =>
    pad.top + (height - pad.top - pad.bottom) * (1 - value / Math.max(max, 1));

  const waitPath = series
    .map((point, index) => `${index === 0 ? "M" : "L"}${xFor(index)},${yFor(point.wait, maxWait)}`)
    .join(" ");
  const arrivalPath = series
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"}${xFor(index)},${yFor(point.arrival, maxArrival)}`,
    )
    .join(" ");
  const areaPath = `${waitPath} L${xFor(series.length - 1)},${height - pad.bottom} L${xFor(0)},${height - pad.bottom} Z`;

  if (!series.length) {
    return <div className="panel empty-viz">Temporal simulation data is not available.</div>;
  }

  const eventStartIndex = series.findIndex((point) => point.tMinutes >= 0);
  const peakWaitIndex = series.reduce(
    (bestIndex, point, index) => (point.wait > series[bestIndex].wait ? index : bestIndex),
    0,
  );

  return (
    <div className="panel temporal-panel">
      <svg viewBox={`0 0 ${width} ${height}`} className="temporal-svg">
        <defs>
          <linearGradient id="temporal-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--acc)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--acc)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => (
          <g key={fraction}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={pad.top + (height - pad.top - pad.bottom) * fraction}
              y2={pad.top + (height - pad.top - pad.bottom) * fraction}
              stroke="var(--line-1)"
              strokeWidth="0.6"
              strokeDasharray="2 4"
            />
            <text
              x={pad.left - 8}
              y={pad.top + (height - pad.top - pad.bottom) * fraction + 4}
              textAnchor="end"
              fontSize="10"
              fill="var(--fg-3)"
            >
              {formatNumber(maxWait * (1 - fraction), 0)}m
            </text>
          </g>
        ))}

        <path d={areaPath} fill="url(#temporal-fill)" />
        <path d={waitPath} stroke="var(--acc)" strokeWidth="2" fill="none" />
        <path d={arrivalPath} stroke="var(--info)" strokeWidth="1.2" fill="none" opacity="0.62" />

        {eventStartIndex >= 0 ? (
          <>
            <line
              x1={xFor(eventStartIndex)}
              x2={xFor(eventStartIndex)}
              y1={pad.top}
              y2={height - pad.bottom}
              stroke="var(--info)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <text
              x={xFor(eventStartIndex) + 6}
              y={pad.top + 12}
              fontSize="9"
              fill="var(--info)"
              letterSpacing="2"
            >
              EVENT START
            </text>
          </>
        ) : null}

        <line
          x1={xFor(peakWaitIndex)}
          x2={xFor(peakWaitIndex)}
          y1={pad.top}
          y2={height - pad.bottom}
          stroke="var(--warn)"
          strokeWidth="1"
          strokeDasharray="2 2"
          opacity="0.8"
        />
        <text
          x={xFor(peakWaitIndex) + 6}
          y={pad.top + 24}
          fontSize="9"
          fill="var(--warn)"
          letterSpacing="1"
        >
          PEAK · {formatNumber(series[peakWaitIndex].wait, 1)}m
        </text>

        {buildTickIndexes(series.length).map((index) => (
          <text
            key={`tick-${index}`}
            x={xFor(index)}
            y={height - 10}
            textAnchor="middle"
            fontSize="9"
            fill="var(--fg-3)"
          >
            T{series[index].tMinutes > 0 ? "+" : ""}
            {formatNumber(series[index].tMinutes, 0)}
          </text>
        ))}
      </svg>

      <div className="temporal-foot">
        <span className="legend-item">
          <span className="legend-line acc" />
          wait
        </span>
        <span className="legend-item">
          <span className="legend-line info" />
          arrival
        </span>
        <span className="temporal-summary">
          Peak congestion at T+{formatNumber(summary?.peak_congestion_time || 0, 0)} · {formatNumber(summary?.peak_congestion_wait || 0, 1)}m
        </span>
      </div>
    </div>
  );
}

function StressPanel({ rows, loading, resilienceScore, mostVulnerable, onRerun }) {
  return (
    <div className="stress-grid">
      <div className="stress-score">
        <div>
          <div className="t-label-sm">Resilience Score</div>
          <div className="banner-num">{resilienceScore != null ? formatNumber(resilienceScore, 0) : "—"}</div>
          <div className="stress-sub">/ 100 · aggregate HES preservation</div>
        </div>
        <div className="stress-copy">
          <div>
            Most vulnerable scenario: <span className="accent-copy inline">{STRESS_META[mostVulnerable]?.label || "pending"}</span>
          </div>
          <button className="btn" onClick={onRerun}>
            {loading ? "Running…" : "↻ Re-run stress panel"}
          </button>
        </div>
      </div>

      <div className="stress-list">
        {loading && !rows.length ? (
          <>
            {[...Array(6)].map((_, index) => (
              <div className="shimmer stress-row" key={`loading-${index}`} />
            ))}
          </>
        ) : (
          rows.map((row) => (
            <div className="stress-row-data" key={row.id}>
              <div>
                <div className="stress-name">{row.label}</div>
                <div className="stress-detail">{row.detail}</div>
              </div>
              <div className="bar">
                <div
                  className={`bar-fill ${row.resilience < 40 ? "danger" : row.resilience < 65 ? "warn" : ""}`}
                  style={{ width: `${row.resilience}%` }}
                />
              </div>
              <div className="stress-value">{formatNumber(row.resilience, 0)}</div>
              <div className={`stress-delta ${row.waitDelta > 0 ? "danger-copy" : "ok-copy"}`}>
                {row.waitDelta > 0 ? "+" : ""}
                {formatNumber(row.waitDelta, 1)}m wait
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function WhatIfPanel({
  form,
  onChange,
  loading,
  graphSummary,
  attendance,
  eventType,
  onRun,
  result,
}) {
  const nodeTypes = graphSummary?.node_types || {};
  const entryNodeCount = graphSummary?.entry_nodes || 4;
  const securityCount = nodeTypes.security ?? entryNodeCount;
  const concessionCount = nodeTypes.concession ?? 0;
  const restroomCount = nodeTypes.restroom ?? 0;
  const seatingCount = nodeTypes.seating ?? 0;
  const ticketingCount = nodeTypes.ticketing ?? 0;
  const staffedNodeCount = securityCount + ticketingCount + concessionCount + restroomCount;

  // Keep the gate-disable slider sane: never let the user disable *every*
  // gate, and cap at 3 so the perturbation stays interpretable.  For a
  // 3-gate venue you can disable 2, etc.
  const maxDisabledGates = Math.max(1, Math.min(3, entryNodeCount - 1));

  // "Extra security servers" means: add N servers to EACH of the
  // `securityCount` checkpoints.  Capped at +4 per lane — beyond that the
  // marginal throughput gain collapses (Erlang-C tail) and the bar is no
  // longer a realistic staffing ask.
  const maxExtraServers = 4;

  // Concise one-liners under each slider.  No essays — a pitch judge reads
  // numbers, not paragraphs.  Scale-aware so the text changes with the venue.
  const gateHint = form.disabledGates > 0
    ? `−${form.disabledGates} of ${entryNodeCount} gates (+ paired security lane${form.disabledGates === 1 ? "" : "s"})`
    : `All ${entryNodeCount} gates online`;

  const serverHint = form.extraServers > 0
    ? `+${form.extraServers * securityCount} lanes total · +${form.extraServers} × ${securityCount} checkpoints`
    : `Baseline · ${securityCount} checkpoints at roster strength`;

  const staffingHint = form.staffingCut > 0
    ? `−${form.staffingCut}% across ${staffedNodeCount} service nodes`
    : `Full roster at ${staffedNodeCount} service nodes`;

  const closedHint = (() => {
    if (!form.closedSection) return "All sections open";
    if (form.closedSection === "seating_") return "Seating bowl offline · concourse-only mode";
    if (form.closedSection === "concession_") return `Close all ${concessionCount} concession stations`;
    if (form.closedSection === "restroom_")   return `Close all ${restroomCount} restroom clusters`;
    return "Close selected section";
  })();

  const attendanceLabel = attendance
    ? `${Number(attendance).toLocaleString()} · ${(eventType || "event").replace(/_/g, " ")}`
    : "active baseline";

  return (
    <div className="analysis-grid">
      <div className="analysis-controls">
        <div className="perturb-head">
          <span className="t-label accent">Perturbation controls</span>
          <span className="perturb-sub">{attendanceLabel} · 500 MC trials</span>
        </div>

        <SliderRow
          label="Disable gates"
          value={form.disabledGates}
          min={0}
          max={maxDisabledGates}
          step={1}
          unit=""
          hint={gateHint}
          onChange={(value) => onChange((current) => ({ ...current, disabledGates: value }))}
        />
        <SliderRow
          label="Extra security servers"
          value={form.extraServers}
          min={0}
          max={maxExtraServers}
          step={1}
          unit=""
          hint={serverHint}
          onChange={(value) => onChange((current) => ({ ...current, extraServers: value }))}
        />
        <SliderRow
          label="Staffing cut"
          value={form.staffingCut}
          min={0}
          max={50}
          step={5}
          unit="%"
          hint={staffingHint}
          onChange={(value) => onChange((current) => ({ ...current, staffingCut: value }))}
        />

        <div className="setup-field">
          <div className="setup-field-label">
            <span>Close section</span>
            <span className="setup-field-val">{form.closedSection ? humanizeCloseSection(form.closedSection) : "none"}</span>
          </div>
          <div className="tweak-options">
            {[
              { value: "", label: "None", count: null },
              { value: "concession_", label: "Concessions", count: concessionCount },
              { value: "restroom_",   label: "Restrooms",   count: restroomCount },
              // Seating is a single absorbing node — closing it simulates
              // concourse-only mode (legitimate but extreme what-if).
              { value: "seating_",    label: "Seating bowl", count: null },
            ].map((option) => (
              <button
                type="button"
                key={option.value || "none"}
                className={`tweak-opt ${form.closedSection === option.value ? "active" : ""}`}
                onClick={() => onChange((current) => ({ ...current, closedSection: option.value }))}
                disabled={option.value !== "" && (option.count ?? 0) === 0}
              >
                {option.label}{option.count !== null && option.count > 0 ? ` · ${option.count}` : ""}
              </button>
            ))}
          </div>
          <div className="slider-hint">{closedHint}</div>
        </div>

        <button className="btn run-whatif-btn" onClick={onRun}>
          {loading ? "Running…" : "Run what-if"}
        </button>
      </div>

      <div className="analysis-results">
        {result ? (
          <>
            <div className="analysis-head">
              <div className="analysis-summary">{result.summary}</div>
              <AppliedPerturbationRibbon applied={result._applied} graphSummary={graphSummary} />
            </div>
            <div className="delta-list">
              <DeltaRow
                label="Expected wait"
                base={result.base?.simulation?.wait_mean}
                modified={result.modified?.simulation?.wait_mean}
                unit="min"
                invert
              />
              <DeltaRow
                label="HES"
                base={result.base?.simulation?.hes_mean}
                modified={result.modified?.simulation?.hes_mean}
              />
              <DeltaRow
                label="Utilization"
                base={scaleFraction(result.base?.simulation?.util_mean)}
                modified={scaleFraction(result.modified?.simulation?.util_mean)}
                unit="%"
                invert
              />
              <DeltaRow
                label="Congestion"
                base={scaleFraction(result.base?.simulation?.congestion_mean)}
                modified={scaleFraction(result.modified?.simulation?.congestion_mean)}
                unit="%"
                invert
              />
              <DeltaRow
                label="Revenue impact"
                base={result.base?.metrics?.revenue?.total_economic_impact}
                modified={result.modified?.metrics?.revenue?.total_economic_impact}
                money
                invert
              />
            </div>

            <div className="analysis-node-grid">
              <NodeListCard title="Improved nodes" nodes={result.improved_nodes || []} tone="ok" />
              <NodeListCard title="Degraded nodes" nodes={result.degraded_nodes || []} tone="danger" />
            </div>
          </>
        ) : (
          <div className="panel panel-empty">
            Run a perturbation to compare the modified scenario against the baseline.
          </div>
        )}
      </div>
    </div>
  );
}

function ComparePanel({ form, onChange, baseConfig, capacity, loading, onRun, result }) {
  return (
    <div className="analysis-grid">
      <div className="analysis-controls">
        <div className="t-label accent">Modified scenario</div>
        <div className="compare-baseline">
          Baseline: {eventName(baseConfig?.event_type)} · {formatNumber(baseConfig?.attendance, 0)} · weather {formatNumber((baseConfig?.weather_factor || 0) * 100, 0)} · transit {formatNumber((baseConfig?.transit_factor || 0) * 100, 0)}
        </div>

        <div className="setup-field">
          <div className="setup-field-label">
            <span>Event type</span>
            <span className="setup-field-val">{eventName(form.eventType)}</span>
          </div>
          <div className="event-grid">
            {EVENT_OPTIONS.slice(0, 4).map((option) => (
              <button
                type="button"
                key={option.id}
                className={`event-opt ${form.eventType === option.id ? "active" : ""}`}
                onClick={() => onChange((current) => ({ ...current, eventType: option.id }))}
              >
                <div className="en">{option.name}</div>
                <div className="ed">{option.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <SliderRow
          label="Attendance"
          value={form.attendance}
          min={100}
          max={Math.max(capacity || 1000, 100)}
          step={500}
          onChange={(value) => onChange((current) => ({ ...current, attendance: value }))}
        />
        <SliderRow
          label="Weather"
          value={form.weather}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(value) => onChange((current) => ({ ...current, weather: value }))}
        />
        <SliderRow
          label="Transit"
          value={form.transit}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(value) => onChange((current) => ({ ...current, transit: value }))}
        />

        <div className="setup-field">
          <div className="setup-field-label">
            <span>Service rate model</span>
            <span className="setup-field-val">{form.serviceRateTier}</span>
          </div>
          <div className="tweak-options">
            {["operational", "literature"].map((tier) => (
              <button
                type="button"
                key={tier}
                className={`tweak-opt ${form.serviceRateTier === tier ? "active" : ""}`}
                onClick={() => onChange((current) => ({ ...current, serviceRateTier: tier }))}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>

        <button className="btn" onClick={onRun}>
          {loading ? "Running…" : "Run compare"}
        </button>
      </div>

      <div className="analysis-results">
        {result ? (
          <>
            <div className="analysis-summary">{result.summary}</div>
            <div className="delta-list">
              <DeltaRow
                label="Expected wait"
                base={result.base?.simulation?.wait_mean}
                modified={result.modified?.simulation?.wait_mean}
                unit="min"
                invert
              />
              <DeltaRow
                label="HES"
                base={result.base?.simulation?.hes_mean}
                modified={result.modified?.simulation?.hes_mean}
              />
              <DeltaRow
                label="Congestion"
                base={scaleFraction(result.base?.simulation?.congestion_mean)}
                modified={scaleFraction(result.modified?.simulation?.congestion_mean)}
                unit="%"
                invert
              />
              <DeltaRow
                label="Breakdown risk"
                base={scaleFraction(result.base?.simulation?.breakdown_mean)}
                modified={scaleFraction(result.modified?.simulation?.breakdown_mean)}
                unit="%"
                invert
              />
              <DeltaRow
                label="Revenue impact"
                base={result.base?.metrics?.revenue?.total_economic_impact}
                modified={result.modified?.metrics?.revenue?.total_economic_impact}
                money
                invert
              />
            </div>

            <div className="analysis-node-grid">
              <NodeListCard title="Improved nodes" nodes={result.improved_nodes || []} tone="ok" />
              <NodeListCard title="Degraded nodes" nodes={result.degraded_nodes || []} tone="danger" />
            </div>
          </>
        ) : (
          <div className="panel panel-empty">
            Modify attendance, weather, transit, or event type, then run a direct compare against the active baseline.
          </div>
        )}
      </div>
    </div>
  );
}

function ChatConsole({ messages, thinking, input, onInputChange, onSubmit, prompts }) {
  const scrollRef = useRef(null);

  useEffect(() => {
    if (!scrollRef.current) {
      return;
    }
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, thinking]);

  return (
    <div className="panel chat-panel">
      <div className="panel-head">
        <span>▸ NL command · ask Metis</span>
        <span>Claude via backend · scenario context attached</span>
      </div>

      <div className="chat-scroll" ref={scrollRef}>
        {messages.map((message, index) => (
          <div key={`${message.role}-${index}`}>
            {message.role === "sys" ? (
              <div className="chat-system">{message.text}</div>
            ) : null}

            {message.role === "tool" ? (
              <div className="chat-tool">
                {message.items.map((item) => (
                  <div key={item}>{item}</div>
                ))}
              </div>
            ) : null}

            {message.role === "user" ? (
              <div className="chat-user">
                <span className="term-prompt">metis@ops~$</span>
                <span>{message.text}</span>
              </div>
            ) : null}

            {message.role === "assistant" ? (
              <div className={`chat-assistant ${message.error ? "error" : ""}`}>
                <div className="t-label-sm accent">Metis</div>
                <div>{message.text}</div>
              </div>
            ) : null}
          </div>
        ))}

        {thinking ? <div className="chat-thinking">metis thinking<span className="blink">●●●</span></div> : null}
      </div>

      <div className="chat-footer">
        <div className="chat-prompts">
          {prompts.map((prompt) => (
            <button
              key={prompt}
              className="tweak-opt"
              onClick={() => onSubmit(prompt)}
            >
              {prompt}
            </button>
          ))}
        </div>

        <form
          className="chat-form"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(input);
          }}
        >
          <span className="term-prompt">metis@ops~$</span>
          <input
            className="input chat-input"
            value={input}
            onChange={(event) => onInputChange(event.target.value)}
            placeholder="Describe a follow-up scenario or ask for operational guidance…"
          />
          <button className="btn" type="submit">
            ↵ Run
          </button>
        </form>
      </div>
    </div>
  );
}

function MathPanel({ simulationResult, temporalResult, specs, dataSources }) {
  const factors = simulationResult?.metrics?.experience?.factors || {};
  const sim = simulationResult?.simulation || {};
  const params = simulationResult?.parameters || {};
  const window = sim.arrival_window_hours;
  const peakRate = sim.peak_arrival_rate_per_hour;
  const nSims = sim.n_simulations || params.n_simulations;
  const computeMs = simulationResult?.computation_time_ms;
  const unstablePct = sim.unstable_node_pct;
  const utilMax = sim.util_max;
  const congProb = sim.congestion_probability;
  const provenance = simulationResult?.data_provenance;

  return (
    <div className="math-grid">
      <DataSourcesCard dataSources={dataSources} provenance={provenance} />

      <div className="panel math-card">
        <div className="t-label accent">Calibration · model assumptions</div>
        <div className="math-formula">
          Peak-hour steady-state · Jackson network · {formatNumber(nSims, 0)} Monte Carlo trials
        </div>
        <table className="math-table">
          <tbody>
            <MathRow label="Arrival window" value={`${formatNumber(window, 2)} h (event-type calibrated)`} />
            <MathRow label="Peak arrival rate" value={`${formatNumber(peakRate, 0)} pph`} />
            <MathRow label="Monte Carlo trials" value={formatNumber(nSims, 0)} />
            <MathRow label="Compute time" value={formatMilliseconds(computeMs)} />
            <MathRow label="Peak utilization ρ*" value={utilMax != null ? formatNumber(utilMax, 2) : "—"} />
            <MathRow label="Congestion probability" value={congProb != null ? `${formatNumber(congProb * 100, 0)}%` : "—"} />
            <MathRow label="Unstable node fraction" value={unstablePct != null ? `${formatNumber(unstablePct * 100, 0)}%` : "—"} />
          </tbody>
        </table>
      </div>

      <div className="panel math-card">
        <div className="t-label accent">Wait time · operational</div>
        <div className="math-formula">
          E[Wq] = [C(s, a) / (s·μ·(1 − ρ))] × (c_a² + c_s²) / 2
        </div>
        <table className="math-table">
          <tbody>
            <MathRow label="Mean wait" value={`${formatNumber(simulationResult?.metrics?.operational?.wait_time?.mean, 1)} min`} />
            <MathRow label="P10 / P90" value={`${formatNumber(simulationResult?.metrics?.operational?.wait_time?.p10, 1)} / ${formatNumber(simulationResult?.metrics?.operational?.wait_time?.p90, 1)} min`} />
            <MathRow label="Utilization" value={formatPercent(simulationResult?.metrics?.operational?.utilization?.mean, 1)} />
            <MathRow label="Bottleneck" value={humanizeNodeId(simulationResult?.metrics?.operational?.bottleneck?.node)} />
            <MathRow label="Throughput" value={`${formatNumber(simulationResult?.metrics?.operational?.throughput?.venue_total, 0)} pph`} />
          </tbody>
        </table>
      </div>

      <div className="panel math-card">
        <div className="t-label accent">HES · experience score</div>
        <div className="math-formula">HES = 100 × weighted quality factors</div>
        <div className="hes-factor-list">
          {Object.entries(factors).map(([key, value]) => (
            <div className="hes-factor" key={key}>
              <span className="hes-name">{key}</span>
              <span className="hes-weight">w={formatNumber(value.weight, 2)}</span>
              <div className="bar">
                <div className="bar-fill" style={{ width: `${clamp((value.score || 0) * 100, 0, 100)}%` }} />
              </div>
              <span className="hes-score">{formatNumber(value.score, 2)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="panel math-card">
        <div className="t-label accent">Temporal envelope</div>
        <div className="math-formula">Fast-mode lifecycle model across arrival → event → egress</div>
        <table className="math-table">
          <tbody>
            <MathRow label="Peak arrival" value={`T+${formatNumber(temporalResult?.temporal?.peak_arrival_time, 0)}`} />
            <MathRow label="Peak congestion" value={`T+${formatNumber(temporalResult?.temporal?.peak_congestion_time, 0)} · ${formatNumber(temporalResult?.temporal?.peak_congestion_wait, 1)} min`} />
            <MathRow label="Congestion duration" value={`${formatNumber(temporalResult?.temporal?.congestion_duration_minutes, 0)} min`} />
            <MathRow label="Total person-hours waiting" value={formatNumber(temporalResult?.temporal?.total_person_hours_waiting, 1)} />
            <MathRow label="Egress time" value={`${formatNumber(temporalResult?.temporal?.total_egress_time_minutes, 0)} min`} />
          </tbody>
        </table>
      </div>

      <div className="panel math-card math-card--wide spec-sheet">
        <div className="spec-sheet-head">
          <span className="t-label accent">Engine specification</span>
          <span className="spec-sheet-meta">
            <span>{(specs?.data_sources?.length ?? 0)} data sources</span>
            <span className="spec-sheet-sep">·</span>
            <span>{(specs?.capabilities?.length ?? 0)} capabilities</span>
            <span className="spec-sheet-sep">·</span>
            <span>v{specs?.version || "—"}</span>
          </span>
        </div>
        <div className="spec-grid spec-grid--wide">
          <SpecBlock title="Methodology" items={Object.values(specs?.methodology || {})} />
          <SpecBlock title="Capabilities" items={specs?.capabilities || []} />
          <SpecBlock title="Limitations" items={specs?.limitations || []} />
          <SpecBlock title="Data sources" items={specs?.data_sources || []} />
        </div>
      </div>
    </div>
  );
}

function MathRow({ label, value }) {
  return (
    <tr>
      <td>{label}</td>
      <td>{value}</td>
    </tr>
  );
}

function kindBadgeClass(kind) {
  switch (kind) {
    case "live":
      return "badge badge-live";
    case "climatology":
    case "cached":
      return "badge badge-cached";
    case "literature":
    case "dataset":
    case "composite":
      return "badge badge-dataset";
    case "fallback_default":
      return "badge badge-fallback";
    case "user_override":
      return "badge badge-user";
    default:
      return "badge";
  }
}

function kindLabel(kind) {
  const map = {
    live: "LIVE",
    cached: "CACHED",
    climatology: "CLIMATOLOGY",
    dataset: "DATASET",
    literature: "LITERATURE",
    composite: "LIVE·COMPOSITE",
    fallback_default: "FALLBACK",
    user_override: "USER",
  };
  return map[kind] || (kind || "—").toString().toUpperCase();
}

function formatCacheAge(seconds) {
  if (seconds == null) return null;
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h`;
  return `${Math.round(seconds / 86400)}d`;
}

function DataSourcesCard({ dataSources, provenance }) {
  const summary = dataSources?.summary;
  const sources = dataSources?.sources || [];
  const weatherProv = provenance?.weather;
  const transitProv = provenance?.transit;
  const generatedAt = provenance?.generated_at;

  const usingFallback =
    weatherProv?.kind === "fallback_default" || transitProv?.kind === "fallback_default";

  return (
    <div className="panel math-card math-card--wide">
      <div className="t-label accent">Data sources · live provenance</div>
      <div className="math-formula">
        Every number the engine consumes is traced to an authoritative source.
        Live API calls are flagged <span className="badge badge-live inline">LIVE</span>,
        peer-reviewed constants are flagged <span className="badge badge-dataset inline">LITERATURE</span>,
        and silent fallbacks are flagged <span className="badge badge-fallback inline">FALLBACK</span>.
      </div>

      {summary ? (
        <div className="data-summary">
          <span className="data-summary-pill">
            <span className="t-label-sm">Total</span>
            <span>{summary.total}</span>
          </span>
          <span className="data-summary-pill">
            <span className="t-label-sm">Live</span>
            <span>{summary.live_available}/{summary.live}</span>
          </span>
          <span className="data-summary-pill">
            <span className="t-label-sm">Dataset</span>
            <span>{summary.dataset}</span>
          </span>
          <span className="data-summary-pill">
            <span className="t-label-sm">Literature</span>
            <span>{summary.literature}</span>
          </span>
          <span className="data-summary-pill">
            <span className="t-label-sm">Cached</span>
            <span>{summary.cached}</span>
          </span>
        </div>
      ) : null}

      {provenance ? (
        <>
          <div className="data-section-head">
            <span className="t-label-sm">This run · resolved inputs</span>
            {generatedAt ? <span className="t-label-sm dim">{generatedAt}</span> : null}
          </div>
          <div className="data-prov-grid">
            <ProvenanceBlock title="Weather" prov={weatherProv} />
            <ProvenanceBlock title="Traffic / transit" prov={transitProv} />
          </div>
          {usingFallback ? (
            <div className="fallback-warning">
              Note: at least one input used a FALLBACK value. Supply an event date &amp;
              time or set TICKETMASTER_API_KEY to ensure every input is live.
            </div>
          ) : null}
        </>
      ) : null}

      <div className="data-section-head">
        <span className="t-label-sm">Registry · all sources</span>
      </div>
      <div className="data-sources-list">
        {sources.map((s) => {
          const hasUrl = Boolean(s.url);
          const meta = (
            <>
              <span className={kindBadgeClass(s.kind)}>{kindLabel(s.kind)}</span>
              <span className="data-source-name">
                {s.name}
                {hasUrl ? <span className="data-source-arrow"> ↗</span> : null}
              </span>
              <span className="data-source-meta">
                {s.requires_key ? (
                  <span className={s.available ? "ok" : "warn"}>
                    {s.available ? "key set" : `needs ${s.key_env_var || "API key"}`}
                  </span>
                ) : (
                  <span className="ok">public</span>
                )}
                {" · "}
                <span className="dim">{s.license || "—"}</span>
              </span>
            </>
          );
          return hasUrl ? (
            <a
              key={s.id}
              className="data-source-row"
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {meta}
            </a>
          ) : (
            <div key={s.id} className="data-source-row data-source-row--static">
              {meta}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ProvenanceBlock({ title, prov }) {
  if (!prov) {
    return (
      <div className="data-prov-block">
        <div className="t-label-sm">{title}</div>
        <div className="dim">no provenance attached</div>
      </div>
    );
  }

  const badgeClass = kindBadgeClass(prov.kind);
  const url = prov.url;
  const cacheAge = formatCacheAge(prov.cache_age_s);

  return (
    <div className="data-prov-block">
      <div className="data-prov-head">
        <span className="t-label-sm">{title}</span>
        <span className={badgeClass}>{kindLabel(prov.kind)}</span>
      </div>
      <div className="data-prov-source">{prov.source}</div>

      {prov.kind === "live" || prov.kind === "climatology" ? (
        <table className="math-table">
          <tbody>
            {prov.date ? <MathRow label="Date" value={String(prov.date)} /> : null}
            {prov.hour != null ? <MathRow label="Hour" value={`${prov.hour}:00 local`} /> : null}
            {prov.temp_f != null ? <MathRow label="Temp" value={`${formatNumber(prov.temp_f, 1)} °F`} /> : null}
            {prov.heat_index_f != null ? <MathRow label="Heat index" value={`${formatNumber(prov.heat_index_f, 1)} °F`} /> : null}
            {prov.weather_severity != null ? (
              <MathRow label="Severity" value={formatNumber(prov.weather_severity, 3)} />
            ) : null}
            {prov.climatology_year ? (
              <MathRow label="Climatology year" value={prov.climatology_year} />
            ) : null}
            {prov.retrieved_at ? <MathRow label="Retrieved" value={prov.retrieved_at} /> : null}
          </tbody>
        </table>
      ) : null}

      {prov.kind === "composite" ? (
        <table className="math-table">
          <tbody>
            {prov.corridor_id ? <MathRow label="Corridor" value={prov.corridor_id} /> : null}
            {prov.corridor_aadt != null ? (
              <MathRow label="AADT" value={formatNumber(prov.corridor_aadt, 0)} />
            ) : null}
            {prov.base_traffic_load != null ? (
              <MathRow label="Base load" value={formatNumber(prov.base_traffic_load, 2)} />
            ) : null}
            {prov.event_overlay_factor != null ? (
              <MathRow label="Event overlay" value={`×${formatNumber(prov.event_overlay_factor, 2)}`} />
            ) : null}
            <MathRow label="Major event date" value={prov.is_major_event_date ? "yes" : "no"} />
            <MathRow label="Holiday" value={prov.is_holiday ? "yes" : "no"} />
            {prov.live_subsources?.events ? (
              <MathRow
                label="Events API"
                value={
                  prov.live_subsources.events.available
                    ? `LIVE · ${prov.live_subsources.events.count} events`
                    : `unavailable (${prov.live_subsources.events.reason || "no key"})`
                }
              />
            ) : null}
            {prov.live_subsources?.holidays ? (
              <MathRow
                label="Holidays API"
                value={`${prov.live_subsources.holidays.source} · cache ${cacheAge || "fresh"}`}
              />
            ) : null}
          </tbody>
        </table>
      ) : null}

      {prov.kind === "fallback_default" ? (
        <table className="math-table">
          <tbody>
            <MathRow label="Value" value={formatNumber(prov.value, 2)} />
            <MathRow label="Reason" value={prov.reason || "—"} />
          </tbody>
        </table>
      ) : null}

      {prov.kind === "user_override" ? (
        <table className="math-table">
          <tbody>
            <MathRow label="Value" value={formatNumber(prov.value, 2)} />
            <MathRow label="Note" value={prov.note || "user supplied"} />
          </tbody>
        </table>
      ) : null}

      {url ? (
        <a
          className="data-prov-link"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
        >
          inspect source ↗
        </a>
      ) : null}
    </div>
  );
}

function SpecBlock({ title, items }) {
  return (
    <div className="spec-block">
      <div className="spec-block-head">
        <span className="t-label-sm">{title}</span>
        <span className="spec-count">{items.length.toString().padStart(2, "0")}</span>
      </div>
      <ul className="spec-list">
        {items.map((item, index) => (
          <li key={`${title}-${index}`}>
            <span className="spec-bullet">{(index + 1).toString().padStart(2, "0")}</span>
            <span className="spec-item-text">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Sheet({ sheetKey, onClose, simulationResult, temporalResult }) {
  const open = Boolean(sheetKey);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function onEscape(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [open, onClose]);

  return (
    <>
      <div className={`sheet-scrim ${open ? "open" : ""}`} onClick={onClose} />
      <aside className={`sheet ${open ? "open" : ""}`}>
        <div className="sheet-head">
          <div>
            <div className="t-label accent">Derivation</div>
            <div className="sheet-title">{sheetTitle(sheetKey)}</div>
          </div>
          <button className="sheet-close" onClick={onClose}>
            ESC ×
          </button>
        </div>
        <div className="sheet-body">
          {sheetKey === "wait" ? <WaitSheet simulationResult={simulationResult} temporalResult={temporalResult} /> : null}
          {sheetKey === "hes" ? <HesSheet simulationResult={simulationResult} /> : null}
          {sheetKey === "safety" ? <SafetySheet simulationResult={simulationResult} /> : null}
          {sheetKey === "revenue" ? <RevenueSheet simulationResult={simulationResult} /> : null}
        </div>
      </aside>
    </>
  );
}

function WaitSheet({ simulationResult, temporalResult }) {
  return (
    <div className="sheet-stack">
      <div className="sheet-formula">Wq ≈ Erlang-C × Allen-Cunneen variance correction</div>
      <table className="sheet-table">
        <tbody>
          <SheetRow label="Mean wait" value={`${formatNumber(simulationResult?.metrics?.operational?.wait_time?.mean, 1)} min`} />
          <SheetRow label="P10 / P90" value={`${formatNumber(simulationResult?.metrics?.operational?.wait_time?.p10, 1)} / ${formatNumber(simulationResult?.metrics?.operational?.wait_time?.p90, 1)} min`} />
          <SheetRow label="Bottleneck" value={humanizeNodeId(simulationResult?.metrics?.operational?.bottleneck?.node)} />
          <SheetRow label="Bottleneck frequency" value={formatPercent(simulationResult?.simulation?.bottleneck_frequency, 0)} />
          <SheetRow label="Peak temporal wait" value={`${formatNumber(temporalResult?.temporal?.peak_congestion_wait, 1)} min`} />
        </tbody>
      </table>
      <div className="sheet-note">
        The queueing view above comes from the real network engine. The main card uses the snapshot Monte Carlo result, and the temporal panel shows when that load becomes binding across the lifecycle.
      </div>
    </div>
  );
}

function HesSheet({ simulationResult }) {
  const factors = simulationResult?.metrics?.experience?.factors || {};
  return (
    <div className="sheet-stack">
      <div className="sheet-formula">HES = 100 × weighted wait, density, temperature, service, and access factors</div>
      <table className="sheet-table">
        <tbody>
          <SheetRow label="HES" value={`${formatNumber(simulationResult?.metrics?.experience?.hes, 1)} / 100`} />
          <SheetRow label="Grade" value={simulationResult?.metrics?.experience?.grade || "—"} />
          <SheetRow label="Dominant detractor" value={simulationResult?.metrics?.experience?.dominant_detractor || "—"} />
          {Object.entries(factors).map(([key, value]) => (
            <SheetRow
              key={key}
              label={`${slugToTitle(key)} factor`}
              value={`${formatNumber(value.score, 2)} · w ${formatNumber(value.weight, 2)}`}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SafetySheet({ simulationResult }) {
  return (
    <div className="sheet-stack">
      <div className="sheet-formula">Safety risk blends crush exposure, flow breakdown, and evacuation time</div>
      <table className="sheet-table">
        <tbody>
          <SheetRow label="Risk level" value={simulationResult?.metrics?.safety?.risk_level || "—"} />
          <SheetRow label="Score" value={`${formatNumber(scaleSafetyScore(simulationResult?.metrics?.safety?.srs), 0)} / 100`} />
          <SheetRow label="Evacuation estimate" value={`${formatNumber(simulationResult?.metrics?.safety?.estimated_evac_minutes, 1)} min`} />
          <SheetRow label="NFPA target" value={`${formatNumber(simulationResult?.metrics?.safety?.nfpa_target_minutes, 1)} min`} />
          <SheetRow label="Dominant risk" value={simulationResult?.metrics?.safety?.dominant_risk || "—"} />
        </tbody>
      </table>
      <div className="sheet-note">{simulationResult?.metrics?.safety?.details}</div>
    </div>
  );
}

function RevenueSheet({ simulationResult }) {
  const revenue = simulationResult?.metrics?.revenue;
  return (
    <div className="sheet-stack">
      <div className="sheet-formula">Revenue impact = current event loss + future ticket demand risk</div>
      <table className="sheet-table">
        <tbody>
          <SheetRow label="Concession loss" value={formatCurrency(revenue?.concession?.lost_revenue)} />
          <SheetRow label="Merchandise loss" value={formatCurrency(revenue?.merchandise?.lost_revenue)} />
          <SheetRow label="Future ticket impact" value={formatCurrency(Math.abs(revenue?.future_tickets?.future_revenue_impact))} />
          <SheetRow label="Total current event loss" value={formatCurrency(revenue?.total_current_event_loss)} />
          <SheetRow label="Total economic impact" value={formatCurrency(revenue?.total_economic_impact)} />
        </tbody>
      </table>
      <div className="sheet-note">{revenue?.summary}</div>
    </div>
  );
}

function SheetRow({ label, value }) {
  return (
    <tr>
      <td>{label}</td>
      <td>{value}</td>
    </tr>
  );
}

function SliderRow({ label, value, min, max, step = 1, unit = "", hint, onChange }) {
  return (
    <div className="slider-row">
      <div className="slider-head">
        <span>{label}</span>
        <span>
          {formatNumber(value, 0)}
          {unit}
        </span>
      </div>
      <input
        className="slider"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {hint ? <div className="slider-hint">{hint}</div> : null}
    </div>
  );
}

function AppliedPerturbationRibbon({ applied, graphSummary }) {
  if (!applied) return null;

  const nodeTypes = graphSummary?.node_types || {};
  const securityCount = nodeTypes.security ?? graphSummary?.entry_nodes ?? 0;
  const staffedCount =
    (nodeTypes.security ?? 0) +
    (nodeTypes.ticketing ?? 0) +
    (nodeTypes.concession ?? 0) +
    (nodeTypes.restroom ?? 0);

  const chips = [];
  if (applied.disabledGates > 0) {
    chips.push({
      k: "Gates",
      v: `−${applied.disabledGates}`,
      tone: "danger",
    });
  }
  if (applied.extraServers > 0) {
    chips.push({
      k: "Servers",
      v: `+${applied.extraServers * securityCount} lanes`,
      tone: "ok",
    });
  }
  if (applied.staffingCut > 0) {
    chips.push({
      k: "Staff",
      v: `−${applied.staffingCut}%`,
      tone: "danger",
    });
  }
  if (applied.closedSection) {
    const label =
      applied.closedSection === "seating_"
        ? "Seating bowl"
        : applied.closedSection === "concession_"
          ? `${nodeTypes.concession ?? "?"} concessions`
          : applied.closedSection === "restroom_"
            ? `${nodeTypes.restroom ?? "?"} restrooms`
            : "section";
    chips.push({ k: "Closed", v: label, tone: "danger" });
  }

  if (!chips.length) return null;

  return (
    <div className="applied-ribbon">
      <span className="applied-ribbon-head">Applied</span>
      {chips.map((chip) => (
        <span key={chip.k} className={`applied-chip ${chip.tone}`}>
          <span className="applied-chip-k">{chip.k}</span>
          <span className="applied-chip-v">{chip.v}</span>
        </span>
      ))}
      <span className="applied-ribbon-foot">
        {staffedCount} service nodes · {securityCount} security checkpoints
      </span>
    </div>
  );
}

function DeltaRow({ label, base, modified, unit = "", money = false, invert = false }) {
  const delta = (modified || 0) - (base || 0);
  const favorable = invert ? delta < 0 : delta > 0;
  const neutral = Math.abs(delta) < 0.001;

  return (
    <div className="delta-row">
      <div className="delta-label">{label}</div>
      <div className="delta-base">{formatDeltaValue(base, { money, unit })}</div>
      <div className="delta-modified">→ {formatDeltaValue(modified, { money, unit })}</div>
      <div className={`delta-diff ${neutral ? "" : favorable ? "ok-copy" : "danger-copy"}`}>
        {neutral
          ? "—"
          : `${delta > 0 ? "▲" : "▼"} ${formatDeltaValue(Math.abs(delta), { money, unit, compact: true })}`}
      </div>
    </div>
  );
}

function NodeListCard({ title, nodes, tone }) {
  return (
    <div className="node-list-card">
      <div className={`t-label-sm ${tone}`}>{title}</div>
      <div className="node-list">
        {nodes.length ? nodes.map((node) => <span key={node}>{humanizeNodeId(node)}</span>) : <span>None</span>}
      </div>
    </div>
  );
}

function buildScenarioPayload(venueId, form) {
  const payload = {
    venue_id: venueId,
    attendance: form.attendance,
    event_type: form.eventType,
    service_rate_tier: form.serviceRateTier,
    // Always request persistence. Backend no-ops silently when Supabase isn't
    // configured, returning the response without a run_id field.
    save: true,
  };

  if (form.eventDate) {
    payload.event_date = form.eventDate;
  }

  if (form.eventTime) {
    payload.event_time = form.eventTime;
  }

  if (form.factorMode === "manual") {
    payload.weather_factor = form.weather / 100;
    payload.transit_factor = form.transit / 100;
  }

  return payload;
}

function buildScenarioPayloadFromRunConfig(runConfig) {
  return {
    venue_id: runConfig.venue_id,
    attendance: runConfig.attendance,
    event_type: runConfig.event_type,
    ...(runConfig.event_date ? { event_date: runConfig.event_date } : {}),
    ...(runConfig.event_time ? { event_time: runConfig.event_time } : {}),
    ...(runConfig.weather_factor != null ? { weather_factor: runConfig.weather_factor } : {}),
    ...(runConfig.transit_factor != null ? { transit_factor: runConfig.transit_factor } : {}),
    ...(runConfig.service_rate_tier ? { service_rate_tier: runConfig.service_rate_tier } : {}),
  };
}

function buildStressPayload(runConfig) {
  return {
    venue_id: runConfig.venue_id,
    attendance: runConfig.attendance,
    event_type: runConfig.event_type,
    ...(runConfig.event_date ? { event_date: runConfig.event_date } : {}),
    ...(runConfig.weather_factor != null ? { weather_factor: runConfig.weather_factor } : {}),
    ...(runConfig.transit_factor != null ? { transit_factor: runConfig.transit_factor } : {}),
  };
}

/**
 * Translate the What-If UI form into the graph-change dict the backend expects.
 *
 * Semantics (matches api.engine_bridge.run_what_if):
 *   - disable_gates:  array of gate ids to take offline.  Backend also disables
 *                     the paired security checkpoint (security_i).  Models a
 *                     gate failure, a CBP lane going down, or a bomb-threat
 *                     closure of one approach.
 *   - add_servers:    { node_id -> new_total } applied per security checkpoint.
 *                     Models staffing up every lane uniformly (e.g. paying for
 *                     more TSA-style screeners league-wide).
 *   - reduce_staffing_pct: single scalar in [0,1) applied to ALL
 *                     security/ticketing/concession/restroom nodes.
 *                     Models a sickout, a union walkout, call-out spikes.
 *   - close_section:  node_id prefix ("concession_", "restroom_", "seating_").
 *                     Every node whose id begins with that prefix is removed
 *                     from the network.  Models a facility-wide shutdown of
 *                     one service tier.
 */
function buildWhatIfChanges(form, entryNodeCount = 4) {
  const changes = {};

  if (form.disabledGates > 0) {
    changes.disable_gates = Array.from(
      { length: form.disabledGates },
      (_, index) => `gate_${index}`,
    );
  }

  if (form.extraServers > 0) {
    // Security checkpoints are named security_0..security_{n_gates-1} — one
    // per entry gate.  Apply the uniform bump to EVERY checkpoint (not just
    // the first four, which used to silently under-count large venues).
    const securityCount = Math.max(1, entryNodeCount || 4);
    changes.add_servers = Object.fromEntries(
      Array.from({ length: securityCount }, (_, index) => [
        `security_${index}`,
        form.extraServers,
      ]),
    );
  }

  if (form.staffingCut > 0) {
    changes.reduce_staffing_pct = form.staffingCut / 100;
  }

  if (form.closedSection) {
    changes.close_section = form.closedSection;
  }

  return changes;
}

function buildInitialWhatIfForm(selectedVenueDetail) {
  return {
    disabledGates: Math.min(1, Math.max(selectedVenueDetail?.graph_summary?.entry_nodes || 1, 1)),
    extraServers: 1,
    staffingCut: 0,
    closedSection: "",
  };
}

function buildInitialCompareForm(config) {
  return {
    eventType: config?.event_type || "nfl",
    attendance: config?.attendance || 1000,
    weather: config?.weather_factor != null ? Math.round(config.weather_factor * 100) : 30,
    transit: config?.transit_factor != null ? Math.round(config.transit_factor * 100) : 50,
    serviceRateTier: config?.service_rate_tier || "operational",
  };
}

function buildChatScenarioContext(runConfig) {
  return {
    venue_id: runConfig.venue_id,
    venue_name: runConfig.venue_name,
    attendance: runConfig.attendance,
    event_type: runConfig.event_type,
    ...(runConfig.event_date ? { event_date: runConfig.event_date } : {}),
    ...(runConfig.event_time ? { event_time: runConfig.event_time } : {}),
    ...(runConfig.weather_factor != null ? { weather_factor: runConfig.weather_factor } : {}),
    ...(runConfig.transit_factor != null ? { transit_factor: runConfig.transit_factor } : {}),
  };
}

function applyChatResults(results, setters) {
  for (const result of results) {
    if (!result) {
      continue;
    }

    if (result.stress_results) {
      setters.setStressResult(result);
      setters.setPhase("results");
      continue;
    }

    if (result.base && result.modified && result.delta) {
      setters.setWhatIfResult(result);
      setters.setSimulationResult(result.modified || null);
      setters.setPhase("results");
      if (result.modified?.venue_id) {
        setters.setSelectedVenueId(result.modified.venue_id);
      }
      if (result.modified?.simulation) {
        setters.setRunConfig((current) => ({
          ...(current || {}),
          venue_id: result.modified.venue_id || current?.venue_id,
          venue_name: result.modified.venue_name || current?.venue_name,
          attendance: result.modified.parameters?.attendance || current?.attendance,
          event_type: result.modified.parameters?.event_type || current?.event_type,
          weather_factor: result.modified.parameters?.weather_factor ?? current?.weather_factor,
          transit_factor: result.modified.parameters?.transit_factor ?? current?.transit_factor,
        }));
      }
      continue;
    }

    if (result.temporal) {
      setters.setTemporalResult(result);
      setters.setPhase("results");
      if (result.venue_id) {
        setters.setSelectedVenueId(result.venue_id);
      }
      if (result.parameters) {
        setters.setRunConfig((current) => ({
          ...(current || {}),
          venue_id: result.venue_id || current?.venue_id,
          venue_name: result.venue_name || current?.venue_name,
          attendance: result.parameters.attendance || current?.attendance,
          event_type: result.parameters.event_type || current?.event_type,
          weather_factor: result.parameters.weather_factor ?? current?.weather_factor,
          transit_factor: result.parameters.transit_factor ?? current?.transit_factor,
          event_duration_hours:
            result.parameters.event_duration_hours || current?.event_duration_hours || 3,
        }));
      }
      continue;
    }

    if (result.simulation) {
      setters.setSimulationResult(result);
      setters.setPhase("results");
      if (result.venue_id) {
        setters.setSelectedVenueId(result.venue_id);
      }
      if (result.parameters) {
        setters.setRunConfig((current) => ({
          ...(current || {}),
          venue_id: result.venue_id || current?.venue_id,
          venue_name: result.venue_name || current?.venue_name,
          attendance: result.parameters.attendance || current?.attendance,
          event_type: result.parameters.event_type || current?.event_type,
          weather_factor: result.parameters.weather_factor ?? current?.weather_factor,
          transit_factor: result.parameters.transit_factor ?? current?.transit_factor,
          service_rate_tier:
            result.parameters.service_rate_tier || current?.service_rate_tier || "operational",
        }));
      }
    }
  }
}

function resetChatState(venueName, setMessages, setConversationId, existingConversationId) {
  if (existingConversationId) {
    clearConversation(existingConversationId).catch(() => {});
  }
  setConversationId(null);
  setMessages(initialChatMessages(venueName));
}

function initialChatMessages(venueName) {
  return [
    {
      role: "sys",
      text: "metis · live intelligence · claude via backend tools",
    },
    {
      role: "assistant",
      text: venueName
        ? `Ready. Ask about ${venueName}, run a stress question, or request a what-if simulation.`
        : "Ready. Run a scenario, then ask follow-up operational questions.",
    },
  ];
}

function buildPromptSuggestions(runConfig, venueName) {
  const venueLabel = venueName || "this venue";
  const attendance = formatNumber(runConfig?.attendance, 0);

  return [
    `What if we close one gate at ${venueLabel}?`,
    `Run the stress panel again and summarize the biggest operational risk.`,
    `Why is HES low for ${venueLabel} at ${attendance} attendance?`,
    `What is the next simulation you would run on this scenario?`,
  ];
}

function buildTickerItems(runConfig, simulationResult, stressResult, health) {
  const items = [];

  if (runConfig) {
    items.push({
      label: `${runConfig.venue_name} · ${eventName(runConfig.event_type)} · ${formatNumber(runConfig.attendance, 0)} attendees`,
      tone: "acc",
    });
  }

  if (simulationResult?.metrics?.operational?.wait_time) {
    items.push({
      label: `wait ${formatNumber(simulationResult.metrics.operational.wait_time.mean, 1)}m · p90 ${formatNumber(simulationResult.metrics.operational.wait_time.p90, 1)}m`,
      tone: "info",
    });
  }

  if (simulationResult?.metrics?.experience?.hes != null) {
    items.push({
      label: `hes ${formatNumber(simulationResult.metrics.experience.hes, 1)} · ${simulationResult.metrics.experience.grade}`,
      tone: "ok",
    });
  }

  if (simulationResult?.metrics?.safety?.risk_level) {
    items.push({
      label: `safety ${simulationResult.metrics.safety.risk_level} · evac ${formatNumber(simulationResult.metrics.safety.estimated_evac_minutes, 0)}m`,
      tone: safetyTone(simulationResult.metrics.safety.risk_level),
    });
  }

  if (stressResult?.resilience_score != null) {
    items.push({
      label: `resilience ${formatNumber(stressResult.resilience_score, 0)} / 100 · worst ${STRESS_META[stressResult.most_vulnerable]?.label || stressResult.most_vulnerable}`,
      tone: stressResult.resilience_score < 45 ? "warn" : "acc",
    });
  }

  const n =
    health && typeof health === "object" && typeof health.venues_loaded === "number"
      ? health.venues_loaded
      : "—";
  items.push({
    label: `${n} venue models online`,
    tone: "acc",
  });

  const out = items.length ? items : [{ label: "Metis command center ready", tone: "acc" }];
  return out.map((item) => ({
    ...item,
    label: sanitizeForTicker(item.label),
  }));
}

function buildStressRows(stressResult) {
  if (!stressResult?.stress_results) {
    return [];
  }

  return Object.entries(stressResult.stress_results).map(([id, item]) => ({
    id,
    label: STRESS_META[id]?.label || slugToTitle(id),
    detail: STRESS_META[id]?.detail || "Stress scenario",
    resilience: clamp(
      stressResult.base_scenario?.simulation?.hes_mean
        ? 100 - Math.max(0, stressResult.base_scenario.simulation.hes_mean - (item.simulation?.hes_mean || 0))
        : 0,
      0,
      100,
    ),
    waitDelta: item.delta?.wait_mean || 0,
  }));
}

function buildGraphNodes(nodeMetrics = {}) {
  return Object.entries(nodeMetrics).map(([id, metrics]) => ({
    id,
    label: compactNodeLabel(id),
    type: inferNodeType(id),
    utilization: metrics.util_mean || 0,
    waitMean: metrics.wait_mean || 0,
    los: metrics.fruin_los_mode || "—",
  }));
}

function buildGraphPositions(nodes, width, height) {
  const groups = {
    gate: nodes.filter((node) => node.type === "gate"),
    security: nodes.filter((node) => node.type === "security"),
    concourse: nodes.filter((node) => node.type === "concourse"),
    concession: nodes.filter((node) => node.type === "concession"),
    restroom: nodes.filter((node) => node.type === "restroom"),
    seating: nodes.filter((node) => node.type === "seating"),
    exit_corridor: nodes.filter((node) => node.type === "exit_corridor"),
    exit: nodes.filter((node) => node.type === "exit"),
    misc: nodes.filter((node) => node.type === "misc"),
  };

  const positions = {};

  layOutVertical(groups.gate, 90, 80, height - 80, positions);
  layOutVertical(groups.security, 230, 90, height - 90, positions);
  layOutVertical(groups.concourse, 430, 140, height - 140, positions);
  layOutGrid(groups.seating, 620, 160, 2, 150, 170, positions);
  layOutHorizontal(groups.concession, 575, 90, 110, positions);
  layOutHorizontal(groups.restroom, 575, height - 70, 110, positions);
  layOutVertical(groups.exit_corridor, 785, 160, height - 160, positions);
  layOutVertical(groups.exit, 900, 70, height - 70, positions);
  layOutHorizontal(groups.misc, width / 2, height / 2, 100, positions);

  return positions;
}

function buildGraphEdges(nodes) {
  const edges = [];
  const gates = nodes.filter((node) => node.type === "gate");
  const security = nodes.filter((node) => node.type === "security");
  const concourse = nodes.filter((node) => node.type === "concourse");
  const seating = nodes.filter((node) => node.type === "seating");
  const concessions = nodes.filter((node) => node.type === "concession");
  const restrooms = nodes.filter((node) => node.type === "restroom");
  const exitCorridors = nodes.filter((node) => node.type === "exit_corridor");
  const exits = nodes.filter((node) => node.type === "exit");

  gates.forEach((gate, index) => {
    const pairedSecurity = security[index] || security[0];
    if (pairedSecurity) {
      edges.push([gate.id, pairedSecurity.id]);
    }
  });

  security.forEach((node) => {
    concourse.forEach((concourseNode) => {
      edges.push([node.id, concourseNode.id]);
    });
  });

  concourse.forEach((node) => {
    seating.forEach((seat) => edges.push([node.id, seat.id]));
    concessions.slice(0, 2).forEach((spot) => edges.push([node.id, spot.id]));
    restrooms.slice(0, 2).forEach((spot) => edges.push([node.id, spot.id]));
  });

  seating.forEach((seat) => {
    exitCorridors.forEach((corridor) => edges.push([seat.id, corridor.id]));
  });

  exitCorridors.forEach((node) => {
    exits.forEach((exit) => edges.push([node.id, exit.id]));
  });

  return edges;
}

function buildTemporalSeries(temporalResult, runConfig) {
  const temporal = temporalResult?.temporal;
  const nodeTimeseries = temporal?.node_timeseries;

  if (!nodeTimeseries) {
    return [];
  }

  const relevantEntries = Object.entries(nodeTimeseries).filter(([nodeId]) => {
    const type = inferNodeType(nodeId);
    return ["gate", "security", "concession", "restroom", "seating"].includes(type);
  });

  if (!relevantEntries.length) {
    return [];
  }

  const sampleLength = relevantEntries[0][1].wait.length;
  const profile = EVENT_PROFILES[runConfig?.event_type] || EVENT_PROFILES.nfl;
  const dtMinutes = 2;
  const eventDuration = runConfig?.event_duration_hours || 3;
  const eventStart = profile.windowMinutes;
  const totalAttendance = runConfig?.attendance || 0;

  const betaRaw = Array.from({ length: sampleLength }, (_, index) => {
    const x = index / Math.max(sampleLength - 1, 1);
    return betaCurve(x, profile.alpha, profile.beta);
  });
  const maxBeta = Math.max(...betaRaw, 1);

  return Array.from({ length: sampleLength }, (_, index) => {
    const waitValues = relevantEntries.map(([, entry]) => entry.wait[index] || 0);
    const meanWait = average(waitValues);
    const tMinutes = index * dtMinutes - eventStart;
    const eventProgress = index * dtMinutes;
    const eventMinutes = eventDuration * 60;
    const egressStart = eventStart + eventMinutes;
    const arrivalIntensity =
      eventProgress <= egressStart
        ? (betaRaw[index] / maxBeta) * totalAttendance * 0.8
        : Math.max(0, (1 - (eventProgress - egressStart) / Math.max(eventMinutes, 1)) * totalAttendance * 0.18);

    return {
      tMinutes,
      wait: meanWait,
      arrival: arrivalIntensity,
    };
  });
}

function getSimulationSummary(simulationResult) {
  const operational = simulationResult?.metrics?.operational || {};
  const experience = simulationResult?.metrics?.experience || {};
  const safety = simulationResult?.metrics?.safety || {};
  const revenue = simulationResult?.metrics?.revenue || {};

  const simBlock = simulationResult?.simulation || {};
  return {
    waitMean: operational.wait_time?.mean || simBlock.wait_mean || 0,
    waitP10: operational.wait_time?.p10 || simBlock.wait_p10 || 0,
    waitP90: operational.wait_time?.p90 || simBlock.wait_p90 || 0,
    hes: experience.hes || simBlock.hes_mean || 0,
    hesGrade: experience.grade || "—",
    safetyScore: scaleSafetyScore(safety.srs ?? simBlock.srs_mean),
    safetyLabel: safety.risk_level || deriveSrsLabel(simBlock.srs_mean),
    revenueImpact: revenue.total_economic_impact || 0,
    computeMs: simulationResult?.computation_time_ms || 0,
    nTrials: simBlock.n_simulations || 0,
    arrivalWindow: simBlock.arrival_window_hours || 0,
    peakRatePerHour: simBlock.peak_arrival_rate_per_hour || 0,
    utilMax: simBlock.util_max,
    congestionProb: simBlock.congestion_probability,
  };
}

function resolveVenueCapacity(venue, detail, eventType) {
  if (detail?.venue?.capacity) {
    const capacity = detail.venue.capacity;
    const eventCapacityMap = {
      nfl: capacity.football,
      concert: capacity.concert_with_floor || capacity.concert,
      concert_large: capacity.concert_with_floor || capacity.concert || capacity.max,
      sports: capacity.basketball || capacity.hockey_nhl || capacity.max,
      boxing_mma: capacity.max || capacity.concert,
      convention: capacity.max,
      festival: capacity.max,
      theater: capacity.max || capacity.seated_concert,
    };

    return (
      eventCapacityMap[eventType] ||
      capacity.max ||
      capacity.app_py_value ||
      venue?.capacity ||
      1000
    );
  }

  return venue?.capacity || 1000;
}

function eventName(eventType) {
  return EVENT_OPTIONS.find((option) => option.id === eventType)?.name || slugToTitle(eventType);
}

function weatherDescriptor(value) {
  if (value < 20) return "mild";
  if (value < 50) return "moderate";
  if (value < 75) return "hot / windy";
  return "extreme";
}

function transitDescriptor(value) {
  if (value < 30) return "disrupted";
  if (value < 60) return "degraded";
  if (value < 85) return "nominal";
  return "peak";
}

function recommendedAttendance(capacity) {
  return roundAttendance(capacity * 0.85);
}

function roundAttendance(value) {
  return Math.max(100, Math.round(value / 500) * 500);
}

function formatUtcClock(date) {
  return `${date.toISOString().slice(0, 10)} | ${date.toISOString().slice(11, 19)} UTC`;
}

function formatNumber(value, decimals = 0) {
  if (value == null || Number.isNaN(Number(value))) {
    return "—";
  }

  return Number(value).toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatCompactNumber(value) {
  if (value == null || Number.isNaN(Number(value))) {
    return "—";
  }

  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Number(value));
}

function formatCurrency(value) {
  if (value == null || Number.isNaN(Number(value))) {
    return "—";
  }

  const absolute = Math.abs(Number(value));
  if (absolute >= 1_000_000_000) {
    return `$${formatNumber(absolute / 1_000_000_000, 2)}B`;
  }
  if (absolute >= 1_000_000) {
    return `$${formatNumber(absolute / 1_000_000, 2)}M`;
  }
  if (absolute >= 1_000) {
    return `$${formatNumber(absolute / 1_000, 0)}K`;
  }
  return `$${formatNumber(absolute, 0)}`;
}

function formatPercent(value, decimals = 0) {
  if (value == null || Number.isNaN(Number(value))) {
    return "—";
  }
  return `${formatNumber(scaleFraction(value), decimals)}%`;
}

function formatMilliseconds(value) {
  if (value == null || Number.isNaN(Number(value))) {
    return "—";
  }
  if (value >= 1000) {
    return `${formatNumber(value / 1000, 2)}s`;
  }
  return `${formatNumber(value, 0)}ms`;
}

function scaleFraction(value) {
  if (value == null || Number.isNaN(Number(value))) {
    return 0;
  }
  return Number(value) <= 1 ? Number(value) * 100 : Number(value);
}

function scaleSafetyScore(value) {
  if (value == null || Number.isNaN(Number(value))) {
    return 0;
  }
  return Number(value) <= 1 ? Number(value) * 100 : Number(value);
}

function deriveSrsLabel(score) {
  if (score == null || Number.isNaN(Number(score))) return "Unknown";
  const v = Number(score);
  if (v < 25) return "LOW";
  if (v < 50) return "MODERATE";
  if (v < 75) return "ELEVATED";
  return "HIGH";
}

function safetyTone(label) {
  if (!label) return "acc";
  if (label === "LOW" || label === "NOMINAL") return "ok";
  if (label === "MODERATE" || label === "ELEVATED") return "warn";
  return "danger";
}

function toneForRecommendation(category = "") {
  const normalized = category.toLowerCase();
  if (normalized.includes("safety")) return "danger";
  if (normalized.includes("experience")) return "info";
  if (normalized.includes("revenue")) return "warn";
  return "acc";
}

function slugToTitle(value = "") {
  return value
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function compactNodeLabel(nodeId) {
  if (!nodeId) {
    return "—";
  }

  if (nodeId.startsWith("gate_")) return `G${Number(nodeId.split("_")[1]) + 1}`;
  if (nodeId.startsWith("security_")) return `SEC ${Number(nodeId.split("_")[1]) + 1}`;
  if (nodeId.startsWith("concession_")) return `F${Number(nodeId.split("_")[1]) + 1}`;
  if (nodeId.startsWith("restroom_")) return `R${Number(nodeId.split("_")[1]) + 1}`;
  if (nodeId.startsWith("exit_")) return `E${Number(nodeId.split("_")[1]) + 1}`;
  if (nodeId === "concourse_main") return "CONCOURSE";
  if (nodeId === "seating_main") return "SEATING";
  if (nodeId === "exit_corridor") return "EXIT FLOW";
  return nodeId.toUpperCase();
}

function humanizeNodeId(nodeId) {
  if (!nodeId) {
    return "—";
  }

  return compactNodeLabel(nodeId)
    .replace("SEC", "Security")
    .replace("CONCOURSE", "Main concourse")
    .replace("SEATING", "Main seating")
    .replace("EXIT FLOW", "Exit corridor");
}

function inferNodeType(nodeId = "") {
  if (nodeId.startsWith("gate_")) return "gate";
  if (nodeId.startsWith("security_")) return "security";
  if (nodeId === "concourse_main") return "concourse";
  if (nodeId.startsWith("concession_")) return "concession";
  if (nodeId.startsWith("restroom_")) return "restroom";
  if (nodeId === "seating_main" || nodeId.startsWith("seating_")) return "seating";
  if (nodeId === "exit_corridor") return "exit_corridor";
  if (nodeId.startsWith("exit_")) return "exit";
  return "misc";
}

function nodeColor(node) {
  if (node.utilization >= 0.95) return "var(--danger)";
  if (node.utilization >= 0.75) return "var(--warn)";
  if (node.utilization >= 0.5) return "var(--acc)";
  if (node.type === "concession") return "var(--info)";
  return "var(--fg-3)";
}

function nodeRadius(node) {
  return 4 + clamp(node.utilization, 0, 1) * 8;
}

function layOutVertical(nodes, x, top, bottom, positions) {
  const span = Math.max(bottom - top, 1);
  nodes.forEach((node, index) => {
    positions[node.id] = {
      x,
      y: top + (span * index) / Math.max(nodes.length - 1, 1),
    };
  });
}

function layOutHorizontal(nodes, centerX, y, gap, positions) {
  if (!nodes.length) return;
  const total = (nodes.length - 1) * gap;
  nodes.forEach((node, index) => {
    positions[node.id] = {
      x: centerX - total / 2 + index * gap,
      y,
    };
  });
}

function layOutGrid(nodes, startX, startY, columns, colGap, rowGap, positions) {
  nodes.forEach((node, index) => {
    positions[node.id] = {
      x: startX + (index % columns) * colGap,
      y: startY + Math.floor(index / columns) * rowGap,
    };
  });
}

function betaCurve(x, alpha, beta) {
  if (x <= 0 || x >= 1) {
    return 0;
  }
  return Math.pow(x, alpha - 1) * Math.pow(1 - x, beta - 1);
}

function buildTickIndexes(length) {
  const indexes = new Set([0, Math.floor(length * 0.25), Math.floor(length * 0.5), Math.floor(length * 0.75), length - 1]);
  return [...indexes].filter((index) => index >= 0 && index < length).sort((a, b) => a - b);
}

function average(values) {
  if (!values.length) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function formatDeltaValue(value, { money, unit, compact }) {
  if (money) {
    return formatCurrency(value);
  }

  const formatted = formatNumber(value, compact ? 1 : 1);
  return unit ? `${formatted}${unit}` : formatted;
}

function humanizeCloseSection(value) {
  if (value === "concession_") return "Concessions";
  if (value === "restroom_") return "Restrooms";
  if (value === "seating_") return "Seating";
  return slugToTitle(value);
}

function buildScenarioKey(config) {
  return JSON.stringify({
    venue_id: config?.venue_id,
    attendance: config?.attendance,
    event_type: config?.event_type,
    weather_factor: config?.weather_factor,
    transit_factor: config?.transit_factor,
    service_rate_tier: config?.service_rate_tier,
  });
}

function sheetTitle(sheetKey) {
  switch (sheetKey) {
    case "wait":
      return "Expected Wait";
    case "hes":
      return "HES · Experience";
    case "safety":
      return "Safety Risk";
    case "revenue":
      return "Revenue Impact";
    default:
      return "";
  }
}

function clamp(value, min, max) {
  return Math.min(Math.max(Number(value), min), max);
}
