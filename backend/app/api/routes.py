from datetime import datetime, timedelta
from app.services.ml.live_ml_service import (
    get_live_ml_prediction,
)
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
import httpx
from app.schemas.forecast import LocationInput
from app.services.assistant_service import answer_question
from app.services.marine_service import (
    get_system_overview,
    get_marine_forecast,
    ProviderRateLimitError,
    MarineWaveDataUnavailableError,
    validate_location,
)
from app.services.intelligence_service import analyze_forecast
from app.services.storm_risk_service import assess_storm_risk
from app.services.ml.multi_horizon_predict_service import (
    predict_multi_horizon,
)
from app.services.ml.historical_replay_service import run_historical_replay


router = APIRouter()


class MultiHorizonInput(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    current: dict
    recent_wave_heights: list[float] = Field(
        min_length=24,
        max_length=1000,
    )


@router.get("/status")
def get_status():
    return {
        "status": "online",
        "app": "OceanCast AI",
        "version": "1.0.0",
        "message": "Backend connection successful.",
    }


@router.get("/overview")
def overview():
    return get_system_overview()


@router.post("/location/validate")
def location_check(location: LocationInput):
    return validate_location(
        location.latitude,
        location.longitude,
    )


@router.get("/marine/forecast")
async def marine_forecast(
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
):
    try:
        return await get_marine_forecast(latitude, longitude)
    except ProviderRateLimitError as exc:
        raise HTTPException(
            status_code=429,
            detail=str(exc),
        )
    except MarineWaveDataUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail=str(exc),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Marine forecast provider unavailable: {exc}",
        )


@router.get("/marine/intelligence")
async def marine_intelligence(
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
):
    try:
        forecast_data = await get_marine_forecast(
            latitude,
            longitude,
        )

        intelligence = analyze_forecast(forecast_data)

        return {
            "status": "success",
            "location": {
                "latitude": latitude,
                "longitude": longitude,
            },
            "forecast_data": forecast_data,
            "intelligence": intelligence,
        }

    except ProviderRateLimitError as exc:
        raise HTTPException(
            status_code=429,
            detail=str(exc),
        )
    except MarineWaveDataUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail=str(exc),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Marine intelligence failed: {exc}",
        )


@router.get("/marine/assistant")
@router.post("/marine/assistant")
async def marine_assistant(
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
    question: str = Query(..., min_length=1, max_length=1000),
):
    try:
        forecast_data = await get_marine_forecast(
            latitude,
            longitude,
        )

        result = answer_question(
            question,
            forecast_data,
        )

        return {
            "status": "success",
            "question": question,
            "location": {
                "latitude": latitude,
                "longitude": longitude,
            },
            "assistant": result,
        }

    except ProviderRateLimitError as exc:
        raise HTTPException(
            status_code=429,
            detail=str(exc),
        )
    except MarineWaveDataUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail=str(exc),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Marine assistant unavailable: {exc}",
        )


@router.get("/marine/predict")
async def marine_prediction(
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
):
    """
    Returns external provider forecast values at 3/6/12/24-hour horizons.

    These values are NOT OceanCast ML predictions.
    """

    try:
        data = await get_marine_forecast(
            latitude,
            longitude,
        )

        forecast = data.get("forecast", [])

        if not forecast:
            raise ValueError("No hourly forecast rows available.")

        valid_rows = []

        for row in forecast:
            timestamp = row.get("time")

            if not timestamp:
                continue

            try:
                parsed = datetime.fromisoformat(
                    str(timestamp).replace("Z", "+00:00")
                )

                # Normalize timestamps to naive datetime so mixed
                # timezone formats do not cause subtraction errors.
                if parsed.tzinfo is not None:
                    parsed = parsed.replace(tzinfo=None)

                valid_rows.append((parsed, row))

            except (ValueError, TypeError):
                continue

        if not valid_rows:
            raise ValueError("Forecast timestamps could not be parsed.")

        valid_rows.sort(key=lambda item: item[0])

        # Use the first forecast timestamp as the provider forecast
        # reference. This avoids server/local timezone assumptions.
        reference_time = valid_rows[0][0]
        current_row = valid_rows[0][1]

        target_hours = [3, 6, 12, 24]
        provider_predictions = {}

        for horizon in target_hours:
            target_time = reference_time + timedelta(hours=horizon)

            best_row = min(
                valid_rows,
                key=lambda item: abs(
                    (item[0] - target_time).total_seconds()
                ),
            )[1]

            provider_predictions[f"{horizon}h"] = {
                "horizon_hours": horizon,
                "target_time": target_time.isoformat(),
                "wave_height_m": best_row.get("wave_height"),
                "wave_period_s": best_row.get("wave_period"),
                "wind_speed": best_row.get("wind_speed"),
                "source": "External marine forecast provider",
                "type": "Provider forecast, not OceanCast ML",
            }

        wave_3h = provider_predictions["3h"]["wave_height_m"]

        return {
            "status": "success",
            "location": {
                "latitude": latitude,
                "longitude": longitude,
            },
            "prediction": {
                # Compatibility fields for existing frontend.
                "prediction": {
                    "wave_height_3h": wave_3h,
                    "forecast_horizon_hours": 3,
                    "unit": "m",
                },
                "provider_forecast": provider_predictions,
                "timeline": [],
                "timeline_method": (
                    "Provider forecast values. No ML timeline "
                    "is generated by this endpoint."
                ),
                "model": {
                    "name": "External Marine Forecast Provider",
                    "metrics": {},
                },
                "input": current_row,
                "timestamp": current_row.get("time"),
                "disclaimer": (
                    "These are external provider forecasts, not "
                    "OceanCast machine-learning predictions. "
                    "Experimental ML inference requires genuine "
                    "historical wave observations."
                ),
            },
            "sources": data.get("sources", []),
        }

    except ProviderRateLimitError as exc:
        raise HTTPException(
            status_code=429,
            detail=str(exc),
        )
    except MarineWaveDataUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail=str(exc),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Wave forecast retrieval failed: {exc}",
        )


@router.post("/marine/ml/predict")
def marine_ml_prediction(
    payload: MultiHorizonInput,
):
    """
    Genuine ML inference requires current marine features
    and at least 24 actual historical wave-height values.
    """

    try:
        return predict_multi_horizon(
            current=payload.current,
            recent_wave_heights=payload.recent_wave_heights,
            latitude=payload.latitude,
            longitude=payload.longitude,
        )

    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=503,
            detail=str(exc),
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        )

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"ML prediction failed: {exc}",
        )

@router.get("/marine/ml/replay")
def marine_ml_historical_replay(
    region: str = Query("goa_coast"),
    timestamp: str | None = Query(None),
):
    """Experimental historical replay using regional dataset observations."""
    try:
        return run_historical_replay(region=region, timestamp=timestamp)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Historical ML replay failed: {exc}",
        )
@router.get("/marine/ml/live-predict")
async def marine_ml_live_prediction(
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
):
    try:
        return await get_live_ml_prediction(
            latitude=latitude,
            longitude=longitude,
        )

    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=503,
            detail=str(exc),
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        )

    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Marine data provider request failed: {exc}",
        )

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Live ML prediction failed: {exc}",
        )


@router.get("/marine/storm-risk")
async def marine_storm_risk(
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
):
    """Experimental rule-based marine risk assessment."""
    try:
        forecast_data = await get_marine_forecast(
            latitude,
            longitude,
        )

        assessment = assess_storm_risk(forecast_data)

        return {
            "status": assessment["status"],
            "location": {
                "latitude": latitude,
                "longitude": longitude,
            },
            "assessment": assessment,
        }

    except ProviderRateLimitError as exc:
        raise HTTPException(
            status_code=429,
            detail=str(exc),
        )

    except MarineWaveDataUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail=str(exc),
        )

    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Marine forecast provider unavailable: {exc}",
        )

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Experimental marine risk assessment failed: {exc}",
        )