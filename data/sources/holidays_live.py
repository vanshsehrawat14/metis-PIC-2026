"""
data/sources/holidays_live.py — Live US public holiday fetcher.

Hits the Nager.Date public-holiday API (free, no key) and caches responses on
disk for 30 days (holiday calendars rarely change). This replaces a previously
hardcoded set of holiday dates in traffic.py.

API:    https://date.nager.at/api/v3/PublicHolidays/{year}/US
License: CC0 (public domain). See https://date.nager.at/Api
"""

from __future__ import annotations

import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import requests

_SRC_DIR = Path(__file__).parent
_CACHE_DIR = _SRC_DIR.parent / "cache"
_CACHE_DIR.mkdir(exist_ok=True)

_API_URL = "https://date.nager.at/api/v3/PublicHolidays/{year}/US"
_CACHE_TTL_SECONDS = 30 * 24 * 3600  # 30 days
_TIMEOUT_S = 8.0

_MEM_CACHE: dict[int, dict] = {}


def _cache_path(year: int) -> Path:
    return _CACHE_DIR / f"holidays_us_{year}.json"


def _load_cache(year: int) -> Optional[dict]:
    path = _cache_path(year)
    if not path.exists():
        return None
    try:
        age = time.time() - path.stat().st_mtime
        if age > _CACHE_TTL_SECONDS:
            return None
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None


def _save_cache(year: int, payload: dict) -> None:
    try:
        with open(_cache_path(year), "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2)
    except Exception:
        pass


def fetch_us_holidays(year: int) -> dict:
    """
    Fetch US public holidays for a given year.

    Returns a dict:
      {
        "year": 2026,
        "dates": {"2026-01-01": "New Year's Day", ...},
        "source": "Nager.Date",
        "url": "https://date.nager.at/api/v3/PublicHolidays/2026/US",
        "retrieved_at": ISO8601 UTC,
        "live": bool,          # True if fetched now, False if served from cache
        "cache_age_s": int,    # seconds since cache was written (0 if live)
      }

    Raises requests.RequestException on network failure with no cache.
    """
    if year in _MEM_CACHE:
        return _MEM_CACHE[year]

    cached = _load_cache(year)
    if cached is not None:
        cache_age = int(time.time() - _cache_path(year).stat().st_mtime)
        cached = {**cached, "live": True, "fetched_fresh": False, "cache_age_s": cache_age}
        _MEM_CACHE[year] = cached
        return cached

    url = _API_URL.format(year=year)
    resp = requests.get(url, timeout=_TIMEOUT_S)
    resp.raise_for_status()
    raw = resp.json()

    dates = {item["date"]: item.get("localName") or item.get("name") for item in raw}
    payload = {
        "year": year,
        "dates": dates,
        "source": "Nager.Date Public Holidays API",
        "url": url,
        "retrieved_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "live": True,
        "fetched_fresh": True,
        "cache_age_s": 0,
    }
    _save_cache(year, payload)
    _MEM_CACHE[year] = payload
    return payload


def is_holiday(date_str: str) -> tuple[bool, Optional[dict]]:
    """
    Check whether a given ISO date (YYYY-MM-DD) is a US federal holiday.

    Returns (is_holiday, provenance_dict). On network failure returns
    (False, {"source": "Nager.Date", "live": False, "error": "..."})
    so callers can fail soft without silently lying to the user.
    """
    try:
        year = int(date_str.split("-", 1)[0])
    except Exception:
        return False, {
            "source": "Nager.Date",
            "live": False,
            "error": f"bad date string: {date_str!r}",
        }

    try:
        payload = fetch_us_holidays(year)
    except Exception as e:
        return False, {
            "source": "Nager.Date Public Holidays API",
            "url": _API_URL.format(year=year),
            "live": False,
            "error": f"{type(e).__name__}: {e}",
        }

    prov = {k: payload[k] for k in ("source", "url", "retrieved_at", "live", "cache_age_s")}
    prov["fetched_fresh"] = payload.get("fetched_fresh", False)
    return date_str in payload["dates"], prov


def source_status() -> dict:
    """
    Lightweight status check used by /data/sources and /health.

    Does not network; reports only whether we have a valid cache for the
    current year. Network check is done lazily on first is_holiday() call.
    """
    year = datetime.now(timezone.utc).year
    cached = _load_cache(year)
    return {
        "source_name": "Nager.Date Public Holidays API",
        "kind": "live",
        "url": "https://date.nager.at/Api",
        "license": "CC0 (public domain)",
        "cached": cached is not None,
        "cache_age_s": (
            int(time.time() - _cache_path(year).stat().st_mtime) if _cache_path(year).exists() else None
        ),
        "requires_key": False,
    }


if __name__ == "__main__":
    for d in ["2026-01-01", "2026-07-04", "2026-04-19", "2026-12-25"]:
        ok, prov = is_holiday(d)
        print(f"{d}  holiday={ok}  live={prov.get('live')}")
