from pathlib import Path
import joblib
import numpy as np
import pandas as pd


ROOT = Path(__file__).resolve().parents[3]
MODEL_PATH = ROOT / "models" / "wave_prediction_model.joblib"


def direction_sin(value):
    if value is None:
        return 0.0
    try:
        return float(np.sin(np.deg2rad(float(value))))
    except (TypeError, ValueError):
        return 0.0


def direction_cos(value):
    if value is None:
        return 1.0
    try:
        return float(np.cos(np.deg2rad(float(value))))
    except (TypeError, ValueError):
        return 1.0


def build_prediction_features(row, latitude, longitude):
    time_value = row.get("time")

    try:
        timestamp = pd.to_datetime(time_value)
    except Exception:
        timestamp = pd.Timestamp.utcnow()

    hour = timestamp.hour
    day = timestamp.dayofyear

    return {
        "wave_height": row.get("wave_height"),
        "wave_period": row.get("wave_period"),
        "wave_direction_sin": direction_sin(row.get("wave_direction")),
        "wave_direction_cos": direction_cos(row.get("wave_direction")),
        "wind_wave_height": row.get("wind_wave_height"),
        "wind_wave_period": row.get("wind_wave_period"),
        "wind_wave_direction_sin": direction_sin(
            row.get("wind_wave_direction")
        ),
        "wind_wave_direction_cos": direction_cos(
            row.get("wind_wave_direction")
        ),
        "swell_wave_height": row.get("swell_wave_height"),
        "swell_wave_period": row.get("swell_wave_period"),
        "swell_wave_direction_sin": direction_sin(
            row.get("swell_wave_direction")
        ),
        "swell_wave_direction_cos": direction_cos(
            row.get("swell_wave_direction")
        ),
        "latitude": latitude,
        "longitude": longitude,
        "hour_sin": np.sin(2 * np.pi * hour / 24),
        "hour_cos": np.cos(2 * np.pi * hour / 24),
        "day_sin": np.sin(2 * np.pi * day / 365),
        "day_cos": np.cos(2 * np.pi * day / 365),
    }


def prepare_features(row, latitude, longitude, bundle):
    features = build_prediction_features(
        row, latitude, longitude
    )

    X = pd.DataFrame([features])[bundle["features"]]

    X = X.replace([np.inf, -np.inf], np.nan)
    X = X.fillna(pd.Series(bundle["medians"]))

    return X


def predict_one(row, latitude, longitude, bundle):
    X = prepare_features(
        row, latitude, longitude, bundle
    )

    predicted = float(bundle["model"].predict(X)[0])

    return max(0.0, predicted)


def predict_wave_3h(forecast_data):
    if not MODEL_PATH.exists():
        raise FileNotFoundError(
            "Trained model not found. Run train_models.py first."
        )

    bundle = joblib.load(MODEL_PATH)

    forecast = forecast_data.get("forecast", [])

    if not forecast:
        raise ValueError("No forecast rows available.")

    location = forecast_data.get("location", {})

    latitude = location.get("requested_latitude", 0)
    longitude = location.get("requested_longitude", 0)

    current = forecast[0]

    predicted_wave = predict_one(
        current, latitude, longitude, bundle
    )

    # Build rolling 3-hour predictions using each available
    # forecast row as a new input state.
    timeline = []

    for row in forecast:
        if not row.get("time"):
            continue

        try:
            input_time = pd.to_datetime(row["time"])
            target_time = input_time + pd.Timedelta(hours=3)
        except Exception:
            continue

        ml_prediction = predict_one(
            row, latitude, longitude, bundle
        )

        timeline.append({
            "input_time": input_time.isoformat(),
            "prediction_time": target_time.isoformat(),
            "forecast_horizon_hours": 3,
            "ml_wave_height": round(ml_prediction, 3),
            "input_wave_height": (
                float(row["wave_height"])
                if row.get("wave_height") is not None
                else None
            ),
            "input_wind_speed": (
                float(row["wind_speed_10m"])
                if row.get("wind_speed_10m") is not None
                else None
            ),
        })

    # Keep the original 3-hour prediction response intact
    return {
        "prediction": {
            "wave_height_3h": round(predicted_wave, 3),
            "forecast_horizon_hours": 3,
            "unit": "m",
        },
        "timeline": timeline,
        "model": {
            "name": bundle["model_name"],
            "metrics": bundle["metrics"],
        },
        "input": {
            "wave_height": current.get("wave_height"),
            "wave_period": current.get("wave_period"),
            "wind_speed": current.get("wind_speed_10m"),
            "latitude": latitude,
            "longitude": longitude,
        },
        "timestamp": current.get("time"),
        "timeline_method": (
            "Each forecast row is evaluated independently by the trained "
            "3-hour model. These are rolling 3-hour estimates, not a "
            "dedicated multi-horizon model."
        ),
        "disclaimer": (
            "Machine-learning estimates based on historical marine data "
            "and forecast inputs. Experimental; not official navigation "
            "or safety guidance."
        ),
    }