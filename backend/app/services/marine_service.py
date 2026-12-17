import asyncio
import math
import logging
import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Any

import httpx

MARINE_URL = "https://marine-api.open-meteo.com/v1/marine"
WEATHER_URL = "https://api.open-meteo.com/v1/forecast"

CACHE_SECONDS = 1800
_provider_cooldown_until = 0.0

_cache: dict[str, tuple[float, dict]] = {}
logger = logging.getLogger(__name__)
_inflight: dict[str, asyncio.Task] = {}


class ProviderRateLimitError(RuntimeError):
    pass
class MarineWaveDataUnavailableError(RuntimeError):
    pass

def _has_usable_wave_data(forecast: list[dict] | None) -> bool:
    if not isinstance(forecast, (list, tuple)):
        return False

    for row in forecast:
        if not isinstance(row, dict):
            continue

        value = row.get("wave_height")
        if isinstance(value, bool) or value is None:
            continue

        try:
            if math.isfinite(float(value)):
                return True
        except (TypeError, ValueError, OverflowError):
            continue

    return False
MARINE_VARIABLES = [
    "wave_height",
    "wave_direction",
    "wave_period",
    "wind_wave_height",
    "wind_wave_direction",
    "swell_wave_height",
    "swell_wave_direction",
    "swell_wave_period",
    "sea_surface_temperature",
    "ocean_current_velocity",
    "ocean_current_direction",
]

WEATHER_VARIABLES = [
    "temperature_2m",
    "relative_humidity_2m",
    "precipitation",
    "pressure_msl",
    "wind_speed_10m",
    "wind_direction_10m",
    "wind_gusts_10m",
]


def get_system_overview():
    from pathlib import Path

    root = Path(__file__).resolve().parents[2]
    models = root / "models"

    return {
        "system": "OceanCast AI",
        "version": "1.0.0",
        "data_mode": "External forecast APIs",
        "modules": {
            "marine_data": "Open-Meteo integration",
            "machine_learning": (
                "Multi-horizon models trained"
                if (models / "multi_horizon_models.joblib").exists()
                else "Model unavailable"
            ),
            "deep_learning": "Not initialized",
            "marine_vision": "Not initialized",
            "assistant": "Foundation ready",
        },
        "model_horizons": [3, 6, 12, 24],
    }


def validate_location(latitude: float, longitude: float):
    valid = (
        -90 <= latitude <= 90
        and -180 <= longitude <= 180
    )

    return {
        "latitude": latitude,
        "longitude": longitude,
        "valid": valid,
    }


async def fetch_json(client: httpx.AsyncClient, url: str, params: dict) -> dict:
    global _provider_cooldown_until

    if time.time() < _provider_cooldown_until:
        raise ProviderRateLimitError(
            "Marine data provider is temporarily rate-limited."
        )

    for attempt in range(2):
        try:
            response = await client.get(url, params=params)
            response.raise_for_status()
            return response.json()

        except httpx.HTTPStatusError as exc:
            status = exc.response.status_code

            if status == 429:
                retry_after = exc.response.headers.get("Retry-After")
                cooldown = 60.0

                if retry_after:
                    try:
                        cooldown = max(1.0, float(retry_after))
                    except ValueError:
                        try:
                            retry_date = parsedate_to_datetime(retry_after)
                            if retry_date.tzinfo is None:
                                retry_date = retry_date.replace(
                                    tzinfo=timezone.utc
                                )
                            cooldown = max(
                                1.0,
                                (retry_date - datetime.now(timezone.utc)).total_seconds(),
                            )
                        except (TypeError, ValueError, OverflowError):
                            pass

                _provider_cooldown_until = max(
                    _provider_cooldown_until,
                    time.time() + cooldown,
                )
                logger.warning(
                    "Marine provider rate limit: host=%s status=%s "
                    "retry_after=%s cooldown_seconds=%.1f",
                    exc.request.url.host,
                    status,
                    retry_after,
                    cooldown,
                )
                raise ProviderRateLimitError(
                    "Open-Meteo returned HTTP 429. Retry after cooldown."
                ) from exc

            if status < 500 or attempt == 1:
                raise

            await asyncio.sleep(1)

        except httpx.RequestError:
            if attempt == 1:
                raise

            await asyncio.sleep(1)

    raise RuntimeError("Marine data provider unavailable")
async def get_marine_forecast(
    latitude: float,
    longitude: float,
) -> dict:

    cache_key = f"{latitude:.3f},{longitude:.3f}"
    cached = _cache.get(cache_key)

    task = _inflight.get(cache_key)

    if task is None:
        task = asyncio.create_task(
            _fetch_marine_forecast(latitude, longitude)
        )
        _inflight[cache_key] = task

        def cleanup(completed):
            if _inflight.get(cache_key) is completed:
                _inflight.pop(cache_key, None)

        task.add_done_callback(cleanup)

    try:
        return await asyncio.shield(task)

    except Exception:
        if cached and _has_usable_wave_data(
            cached[1].get("forecast", [])
        ):
            age = time.time() - cached[0]
            result = cached[1].copy()
            result["cached"] = True
            result["stale"] = True
            result["cache_age_seconds"] = round(age)
            result["provider_status"] = "stale_cache"
            return result

        raise
async def _fetch_marine_forecast(
    latitude: float,
    longitude: float,
) -> dict:

    cache_key = f"{latitude:.3f},{longitude:.3f}"
    now = time.time()

    cached = _cache.get(cache_key)

    if cached and now - cached[0] < CACHE_SECONDS:
        result = cached[1].copy()
        if _has_usable_wave_data(result.get("forecast", [])):
            result["cached"] = True
            return result
        _cache.pop(cache_key, None)
        cached = None

    if now < _provider_cooldown_until:
        raise ProviderRateLimitError(
            "Open-Meteo provider is temporarily rate-limited. "
            "Please retry after the cooldown."
        )

    marine_params = {
        "latitude": latitude,
        "longitude": longitude,
        "hourly": ",".join(MARINE_VARIABLES),
        "forecast_hours": 24,
        "timezone": "auto",
        "cell_selection": "sea",
    }

    weather_params = {
        "latitude": latitude,
        "longitude": longitude,
        "hourly": ",".join(WEATHER_VARIABLES),
        "forecast_hours": 24,
        "timezone": "auto",
    }

    timeout = httpx.Timeout(25.0)

    async with httpx.AsyncClient(timeout=timeout) as client:
        marine_data = None
        selected_model = None

        for model in ("dwd_gwam", "best_match"):
            model_params = {
                **marine_params,
                "models": model,
            }

            try:
                candidate = await fetch_json(
                    client,
                    MARINE_URL,
                    model_params,
                )
            except ProviderRateLimitError:
                logger.warning(
                    "Marine forecast request rate-limited: model=%s",
                    model,
                )
                raise
            except (httpx.RequestError, httpx.HTTPStatusError):
                continue

            hourly = candidate.get("hourly", {})
            times = hourly.get("time", [])
            wave_values = hourly.get("wave_height", [])

            candidate_rows = [
                {"wave_height": value}
                for value in wave_values
            ] if isinstance(wave_values, list) else []

            if not times or not _has_usable_wave_data(candidate_rows):
                continue

            marine_data = candidate
            selected_model = model
            break

        if marine_data is None:
            raise MarineWaveDataUnavailableError(
                "DWD GWAM and best_match returned no usable wave data."
            )

        try:
            weather_data = await fetch_json(
                client,
                WEATHER_URL,
                weather_params,
            )
        except ProviderRateLimitError:
            logger.warning(
                "Weather forecast request rate-limited."
            )
            raise
        primary_sst = (
            marine_data.get("hourly", {}).get(
                "sea_surface_temperature", []
            )
        )

        has_primary_sst = (
            isinstance(primary_sst, list)
            and len(primary_sst) >= len(
                marine_data.get("hourly", {}).get("time", [])
            )
            and all(
                isinstance(value, (int, float))
                and not isinstance(value, bool)
                and math.isfinite(value)
                for value in primary_sst[
                    :len(marine_data.get("hourly", {}).get("time", []))
                ]
            )
        )

        sst_data = None

        if not has_primary_sst:
            try:
                sst_data = await fetch_json(
                    client,
                    MARINE_URL,
                    {
                        "latitude": latitude,
                        "longitude": longitude,
                        "hourly": "sea_surface_temperature",
                        "forecast_hours": 24,
                        "timezone": "auto",
                        "cell_selection": "sea",
                    },
                )
            except (
                httpx.RequestError,
                httpx.HTTPStatusError,
                RuntimeError,
            ):
                sst_data = None

    marine_hourly = marine_data.get("hourly", {})
    weather_hourly = weather_data.get("hourly", {})

    marine_times = marine_hourly.get("time", [])
    weather_times = weather_hourly.get("time", [])

    if not marine_times or not weather_times:
        raise ValueError(
            "Marine or weather provider returned no hourly data."
        )
    sst_lookup = {}

    if isinstance(sst_data, dict):
        sst_hourly = sst_data.get("hourly", {})
        sst_times = sst_hourly.get("time", [])
        sst_values = sst_hourly.get("sea_surface_temperature", [])

        if isinstance(sst_times, list) and isinstance(sst_values, list):
            sst_lookup = {
                timestamp: sst_values[index]
                for index, timestamp in enumerate(sst_times)
                if index < len(sst_values)
                and sst_values[index] is not None
            }

    weather_lookup = {}

    for index, timestamp in enumerate(weather_times):
        weather_lookup[timestamp] = {
            key: values[index]
            for key, values in weather_hourly.items()
            if key != "time" and index < len(values)
        }

    combined = []

    for index, timestamp in enumerate(marine_times):
        row: dict[str, Any] = {
            "time": timestamp
        }

        for key, values in marine_hourly.items():
            if key != "time" and index < len(values):
                row[key] = values[index]

        row.update(
            weather_lookup.get(timestamp, {})
        )
        if row.get("sea_surface_temperature") is None:
            sst_value = sst_lookup.get(timestamp)
            if sst_value is not None:
                row["sea_surface_temperature"] = sst_value

        combined.append(row)

    if not _has_usable_wave_data(combined):
        raise MarineWaveDataUnavailableError(
            "Marine provider returned no usable wave_height values."
        )

    result = {
        "location": {
            "requested_latitude": latitude,
            "requested_longitude": longitude,
            "marine_grid_latitude": marine_data.get("latitude"),
            "marine_grid_longitude": marine_data.get("longitude"),
            "weather_grid_latitude": weather_data.get("latitude"),
            "weather_grid_longitude": weather_data.get("longitude"),
        },
        "timezone": marine_data.get("timezone"),
        "units": {
            **marine_data.get("hourly_units", {}),
            **weather_data.get("hourly_units", {}),
        },
        "forecast": combined,
        "sources": [
            {
                "name": "Open-Meteo Marine API",
                "type": "Model forecast",
                "url": "https://open-meteo.com/en/docs/marine-weather-api",
            },
            {
                "name": "Open-Meteo Weather API",
                "type": "Model forecast",
                "url": "https://open-meteo.com/en/docs",
            },
        ],
        "provider_model": selected_model,
        "data_type": "forecast",
        "cached": False,
        "generated_at": time.strftime(
            "%Y-%m-%dT%H:%M:%SZ",
            time.gmtime(),
        ),
    }

    _cache[cache_key] = (now, result)

    return result