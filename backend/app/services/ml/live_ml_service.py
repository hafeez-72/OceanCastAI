import asyncio
from datetime import datetime

import httpx
import numpy as np

from app.services.ml.multi_horizon_predict_service import (
    predict_multi_horizon,
)
from app.services.ml.explainability_service import (
    explain_multi_horizon,
)


from app.services.ml.uncertainty_service import (
    calculate_forecast_uncertainty,
)
MARINE_URL = "https://marine-api.open-meteo.com/v1/marine"

MARINE_VARIABLES = [
    "wave_height",
    "wave_direction",
    "wave_period",
    "wind_wave_height",
    "wind_wave_period",
    "wind_wave_direction",
    "swell_wave_height",
    "swell_wave_period",
    "swell_wave_direction",
]


async def get_live_ml_prediction(latitude: float, longitude: float):
    """
    Fetch 24 preceding hourly marine model values and the latest
    hourly row, then generate experimental ML predictions and SHAP.
    """

    params = {
        "latitude": latitude,
        "longitude": longitude,
        "hourly": ",".join(MARINE_VARIABLES),
        "past_hours": 24,
        "forecast_hours": 1,
        "timezone": "UTC",
        "cell_selection": "sea",
    }

    timeout = httpx.Timeout(40.0)

    async with httpx.AsyncClient(timeout=timeout) as client:
        response = await client.get(MARINE_URL, params=params)
        response.raise_for_status()
        payload = response.json()

    hourly = payload.get("hourly", {})
    times = hourly.get("time", [])

    if len(times) < 25:
        raise ValueError(
            f"Expected 25 hourly timestamps, received {len(times)}."
        )

    # Keep exactly 24 preceding rows and one latest/current row.
    selected_times = times[-25:]

    parsed_times = [
        datetime.fromisoformat(value)
        for value in selected_times
    ]

    for previous, current_time in zip(
        parsed_times,
        parsed_times[1:],
    ):
        difference = (
            current_time - previous
        ).total_seconds()

        if difference != 3600:
            raise ValueError(
                "Marine input timestamps are not consecutive hourly values."
            )

    for variable in MARINE_VARIABLES:
        values = hourly.get(variable)

        if values is None or len(values) < 25:
            raise ValueError(
                f"Marine provider did not return enough values for {variable}."
            )

        selected_values = values[-25:]

        if any(value is None for value in selected_values):
            raise ValueError(
                f"Missing marine values detected in {variable}."
            )

        if any(
            not np.isfinite(float(value))
            for value in selected_values
        ):
            raise ValueError(
                f"Invalid marine values detected in {variable}."
            )

    current = {
        variable: hourly[variable][-1]
        for variable in MARINE_VARIABLES
    }
    current["time"] = selected_times[-1]

    # These are the 24 rows BEFORE the latest/current row.
    recent_wave_heights = [
        float(value)
        for value in hourly["wave_height"][-25:-1]
    ]

    if len(recent_wave_heights) != 24:
        raise ValueError(
            "Could not construct exactly 24 preceding wave-height values."
        )

    # Both services receive precisely the same model input.
    prediction = await asyncio.to_thread(
        predict_multi_horizon,
        current,
        recent_wave_heights,
        latitude,
        longitude,
    )

    explainability = await asyncio.to_thread(
        explain_multi_horizon,
        current,
        recent_wave_heights,
        latitude,
        longitude,
    )

    uncertainty = await asyncio.to_thread(
        calculate_forecast_uncertainty,
        current,
        recent_wave_heights,
        latitude,
        longitude,
    )
    return {
        "status": "success",
        "prediction_type": "Experimental live-input ML prediction",
        "location": {
            "requested_latitude": latitude,
            "requested_longitude": longitude,
            "marine_grid_latitude": payload.get("latitude"),
            "marine_grid_longitude": payload.get("longitude"),
        },
        "current_timestamp": current["time"],
        "history": {
            "preceding_hourly_values": len(recent_wave_heights),
            "first_timestamp": selected_times[0],
            "last_preceding_timestamp": selected_times[-2],
            "source": "Open-Meteo Marine API recent hourly model data",
            "actual_buoy_observations": False,
        },
        "current_conditions": current,
        "prediction": prediction,
        "explainability": explainability,
        "uncertainty": uncertainty,
        "source": {
            "name": "Open-Meteo Marine API",
            "type": "Marine model data",
            "url": "https://open-meteo.com/en/docs/marine-weather-api",
        },
        "limitations": [
            "Predictions are experimental model outputs, not official forecasts.",
            "Recent hourly inputs are marine model data, not actual buoy observations.",
            "SHAP values explain model behaviour, not physical causes.",
            "Use official marine forecasts and authorities for safety decisions.",
        ],
    }