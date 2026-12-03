from pathlib import Path
import json

import joblib
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[3]
MODEL_PATH = ROOT / "models" / "multi_horizon_models.joblib"
METRICS_PATH = ROOT / "models" / "multi_horizon_metrics.json"


def _safe_float(value):
    try:
        if value is None:
            return None
        value = float(value)
        return value if np.isfinite(value) else None
    except (TypeError, ValueError):
        return None


def _direction_features(value, prefix):
    value = _safe_float(value) or 0.0
    radians = np.deg2rad(value)
    return {
        f"{prefix}_sin": float(np.sin(radians)),
        f"{prefix}_cos": float(np.cos(radians)),
    }


def _build_feature_row(current, recent_wave_heights, latitude, longitude):
    timestamp = pd.to_datetime(current.get("time"), errors="coerce")
    if pd.isna(timestamp):
        raise ValueError("A valid current timestamp is required.")

    history = [float(v) for v in recent_wave_heights]
    if len(history) < 24:
        raise ValueError("At least 24 hourly historical wave observations are required.")
    if any(not np.isfinite(v) or v < 0 for v in history):
        raise ValueError("Historical wave heights must be finite and non-negative.")
    history = history[-24:]

    features = {
        "wave_height": _safe_float(current.get("wave_height")),
        "wave_period": _safe_float(current.get("wave_period")),
        "wind_wave_height": _safe_float(current.get("wind_wave_height")),
        "wind_wave_period": _safe_float(current.get("wind_wave_period")),
        "swell_wave_height": _safe_float(current.get("swell_wave_height")),
        "swell_wave_period": _safe_float(current.get("swell_wave_period")),
        "latitude": float(latitude),
        "longitude": float(longitude),
        "hour": int(timestamp.hour),
        "day_of_year": int(timestamp.dayofyear),
        "month": int(timestamp.month),
        "hour_sin": float(np.sin(2 * np.pi * timestamp.hour / 24)),
        "hour_cos": float(np.cos(2 * np.pi * timestamp.hour / 24)),
        "day_sin": float(np.sin(2 * np.pi * timestamp.dayofyear / 365.25)),
        "day_cos": float(np.cos(2 * np.pi * timestamp.dayofyear / 365.25)),
    }

    features.update(_direction_features(current.get("wave_direction"), "wave_direction"))
    features.update(_direction_features(current.get("wind_wave_direction"), "wind_wave_direction"))
    features.update(_direction_features(current.get("swell_wave_direction"), "swell_wave_direction"))

    features.update({
        "wave_lag_1h": history[-1],
        "wave_lag_3h": history[-3],
        "wave_lag_6h": history[-6],
        "wave_lag_12h": history[-12],
        "wave_lag_24h": history[-24],
        "wave_rolling_mean_6h": float(np.mean(history[-6:])),
        "wave_rolling_mean_12h": float(np.mean(history[-12:])),
        "wave_rolling_std_12h": float(np.std(history[-12:], ddof=1)),
    })

    # Compatibility aliases for any feature names in older model bundles.
    features["swell_wave"] = features["swell_wave_height"]

    missing = [k for k, v in features.items() if v is None]
    if missing:
        raise ValueError("Required current marine values missing: " + ", ".join(missing))

    return features


def predict_multi_horizon(current, recent_wave_heights, latitude, longitude):
    if not MODEL_PATH.exists():
        raise FileNotFoundError("Multi-horizon model bundle is missing.")
    if not METRICS_PATH.exists():
        raise FileNotFoundError("Model evaluation metrics file is missing.")

    models = joblib.load(MODEL_PATH)
    with open(METRICS_PATH, "r", encoding="utf-8") as f:
        metrics = json.load(f)

    feature_values = _build_feature_row(current, recent_wave_heights, latitude, longitude)
    results = []

    for horizon in ["3h", "6h", "12h", "24h"]:
        if horizon not in models:
            continue
        bundle = models[horizon]
        feature_columns = bundle["features"]
        row = pd.DataFrame([feature_values])

        missing_columns = [c for c in feature_columns if c not in row.columns]
        if missing_columns:
            raise ValueError(f"Required model features missing for {horizon}: {missing_columns}")

        X = row[feature_columns].replace([np.inf, -np.inf], np.nan)
        if X.isna().any().any():
            raise ValueError(f"Missing feature values for {horizon} model.")

        prediction = max(0.0, float(bundle["model"].predict(X)[0]))
        results.append({
            "horizon_hours": int(horizon[:-1]),
            "predicted_wave_height_m": round(prediction, 3),
            "model_type": "ExtraTreesRegressor",
            "evaluation": metrics.get(horizon, {}),
        })

    return {
        "status": "success",
        "prediction_type": "Experimental ML wave-height prediction",
        "unit": "m",
        "predictions": results,
        "model": {
            "name": "OceanCast AI Multi-Horizon Extra Trees",
            "horizons": [r["horizon_hours"] for r in results],
            "training_dataset": "Regional historical marine datasets",
        },
        "input_quality": {
            "historical_observations_used": len(recent_wave_heights),
            "historical_requirement": 24,
            "history_source": "Open-Meteo archived marine model data (not buoy observations)",
        },
        "limitations": [
            "Model training and historical inputs use archived Open-Meteo marine model data, not buoy observations.",
            "Test metrics are not guaranteed prediction accuracy.",
            "Use official marine forecasts for safety decisions.",
        ],
    }
