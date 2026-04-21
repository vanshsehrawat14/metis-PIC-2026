import { apiUrl } from '../utils/apiBase.js';

async function request(method, path, body = null) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(apiUrl(path), opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || `API error ${res.status}`);
  }
  return res.json();
}

export function useMetisAPI() {
  async function chat(message, conversationId = null, scenario = null) {
    return request('POST', '/chat', {
      message,
      conversation_id: conversationId,
      ...(scenario ? { scenario } : {}),
    });
  }

  async function simulate(params) {
    return request('POST', '/simulate', params);
  }

  async function simulateTemporal(params) {
    return request('POST', '/simulate/temporal', params);
  }

  async function stressTest(params) {
    return request('POST', '/stress-test', params);
  }

  async function whatIf(params) {
    return request('POST', '/scenario/what-if', params);
  }

  async function getVenues() {
    return request('GET', '/venues');
  }

  async function getVenue(venueId) {
    return request('GET', `/venues/${venueId}`);
  }

  async function getSpecs() {
    return request('GET', '/specs');
  }

  async function getHealth() {
    return request('GET', '/health');
  }

  async function deleteConversation(conversationId) {
    return request('DELETE', `/chat/${conversationId}`);
  }

  async function getRun(runId) {
    return request('GET', `/runs/${runId}`);
  }

  async function listScenarios() {
    return request('GET', '/scenarios');
  }

  async function getScenario(slug) {
    return request('GET', `/scenarios/${slug}`);
  }

  return {
    chat, simulate, simulateTemporal, stressTest, whatIf,
    getVenues, getVenue, getSpecs, getHealth, deleteConversation,
    getRun, listScenarios, getScenario,
  };
}
