import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import * as Sentry from '@sentry/react';
import App from './App';
import './styles/globals.css';

// Sentry is opt-in via VITE_SENTRY_DSN. Staying uninitialized when unset so
// local dev produces zero noise.
const sentryDsn = import.meta.env.VITE_SENTRY_DSN;
if (sentryDsn) {
  try {
    const integrations = [];
    if (typeof Sentry.browserTracingIntegration === 'function') {
      integrations.push(Sentry.browserTracingIntegration());
    }
    Sentry.init({
      dsn: sentryDsn,
      environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || 'production',
      tracesSampleRate: Number(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE || 0.1),
      integrations,
    });
  } catch (e) {
    console.error('Sentry init failed (non-fatal):', e);
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/runs/:runId" element={<App />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
