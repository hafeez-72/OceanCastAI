import asyncio
import time
from typing import Any

import httpx


MARINE_URL = "https://marine-api.open-meteo.com/v1/marine"
WEATHER_URL = "https://api.open-meteo.com/v1/forecast"

CACHE_SECONDS = 600
_cache: dict[str, tuple[float, dict]] = {}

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


async def fetch_json(
    client: httpx.AsyncClient,
    url: str,
    params: dict,
) -> dict:
    response = await client.get(url, params=params)
    response.raise_for_status()
    return response.json()


async def get_marine_forecast(
    latitude: float,
    longitude: float,
) -> dict:

    cache_key = f"{latitude:.3f},{longitude:.3f}"
    now = time.time()

    cached = _cache.get(cache_key)

    if cached and now - cached[0] < CACHE_SECONDS:
        result = cached[1].copy()
        result["cached"] = True
        return result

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

    async with httpx.AsyncClient(
        timeout=timeout
    ) as client:

        marine_task = fetch_json(
            client,
            MARINE_URL,
            marine_params,
        )

        weather_task = fetch_json(
            client,
            WEATHER_URL,
            weather_params,
        )

        marine_data, weather_data = await asyncio.gather(
            marine_task,
            weather_task,
        )

    marine_hourly = marine_data.get("hourly", {})
    weather_hourly = weather_data.get("hourly", {})

    marine_times = marine_hourly.get("time", [])
    weather_times = weather_hourly.get("time", [])

    if not marine_times or not weather_times:
        raise ValueError(
            "Marine or weather provider returned no hourly data."
        )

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

        combined.append(row)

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
        "data_type": "forecast",
        "cached": False,
        "generated_at": time.strftime(
            "%Y-%m-%dT%H:%M:%SZ",
            time.gmtime(),
        ),
    }

    _cache[cache_key] = (now, result)

    return result