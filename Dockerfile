# â”€â”€â”€ Vane API (FastAPI) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# Thin image suitable for Railway / Fly.io. The Vite SPA is deployed
# separately on Cloudflare Pages and talks to this image over HTTPS.
#
# Build:   docker build -t vane-api .
# Run:     docker run -p 8000:8000 --env-file .env vane-api

FROM python:3.11-slim AS runtime

# Install the minimum system packages needed for the scientific stack.
# Keeping this tight is important because Railway charges for build minutes.
RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential \
        curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy and install dependencies first so Docker layer caching works across
# source-code edits.
COPY requirements.txt ./
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

# Copy the whole repo. We intentionally copy everything (not just /api/) so
# that data/sources/*.json and data/venues/*.json stay bundled with the image.
COPY . .

# Railway / Fly inject PORT at runtime; default 8000 for local docker runs.
# If Railway public networking uses a custom target port, set service variable
# PORT to the same value so uvicorn binds where the edge proxies.
ENV PORT=8000
ENV PYTHONUNBUFFERED=1
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
    CMD curl -fsS "http://127.0.0.1:${PORT:-8000}/ready" > /dev/null || exit 1

# ${PORT:-8080}: Railway injects PORT; if unset, match common public target port.
CMD ["sh", "-c", "echo \"Vane API listening on 0.0.0.0:${PORT:-8080}\" && exec uvicorn api.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
