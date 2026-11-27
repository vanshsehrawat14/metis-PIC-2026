# Metis

Metis is a venue simulator built for the 2026 UNLV President's Innovation
Challenge, where it was a finalist. The codebase previously used the name Vane.

Metis models crowd flow through gates, security, concessions and exits. It
estimates wait times, queue lengths, congestion and evacuation times. The web app
uses a queueing network and Monte Carlo trials to compare changes in attendance,
staffing and routing.

## Run locally

Install the Python dependencies:

```sh
pip install -r requirements.txt
```

Run the Streamlit demo:

```sh
streamlit run app.py
```

For the full web app, start the API and frontend in separate terminals:

```sh
uvicorn api.main:app --port 8000
```

```sh
cd web
npm ci
npm run dev
```

The web app opens at http://localhost:5173 and the API docs at
http://localhost:8000/docs. The simulator runs without an API key. Optional chat
and persistence use the settings in `.env.example`.

## Model and validation

The Streamlit demo uses a single-node queue. The web app models a network of
service points and simulates variation in arrivals and service rates. Venue
inputs include source and confidence information. Back-tests use public event
reports. Wait and evacuation estimates depend on the venue layout and available
service-rate data.

- [Architecture](docs/ARCHITECTURE.md)
- [Queueing model](docs/MATH.md)
- [Data sources](docs/data_sources.md)
- [Benchmarks and validation](docs/BENCHMARKS_AND_VALIDATION.md)

Run the backend tests with `python -m pytest tests/ -q` and build the frontend
with `npm run build` from `web/`.
