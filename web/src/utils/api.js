import { apiUrl } from "./apiBase.js";

async function request(method, path, body) {
  const options = {
    method,
    headers: {
      "Content-Type": "application/json",
    },
  };

  if (body !== undefined) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(apiUrl(path), options);

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: response.statusText }));
    throw new Error(error.detail || `API error ${response.status}`);
  }

  return response.json();
}

export function getHealth() {
  return request("GET", "/health");
}

export function getVenues() {
  return request("GET", "/venues");
}

export function getVenue(venueId) {
  return request("GET", `/venues/${venueId}`);
}

export function getSpecs() {
  return request("GET", "/specs");
}

export function getDataSources() {
  return request("GET", "/data/sources");
}

export function simulate(payload) {
  return request("POST", "/simulate", payload);
}

export function simulateTemporal(payload) {
  return request("POST", "/simulate/temporal", payload);
}

export function stressTest(payload) {
  return request("POST", "/stress-test", payload);
}

export function whatIf(payload) {
  return request("POST", "/scenario/what-if", payload);
}

export function compareScenarios(payload) {
  return request("POST", "/scenario/compare", payload);
}

export function chat(payload) {
  return request("POST", "/chat", payload);
}

export function clearConversation(conversationId) {
  return request("DELETE", `/chat/${conversationId}`);
}

export function getRun(runId) {
  return request("GET", `/runs/${runId}`);
}

export function listScenarios() {
  return request("GET", "/scenarios");
}

export function getScenario(slug) {
  return request("GET", `/scenarios/${slug}`);
}
