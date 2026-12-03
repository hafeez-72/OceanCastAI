from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from app.services.ml.multi_horizon_predict_service import (
    MODEL_PATH,
    METRICS_PATH,
    _build_feature_row,
)


def calculate_forecast_uncertainty(
    current,
    recent_wave_heights,
    latitude,
    longitude,
):
    """
    Experimental uncertainty diagnostics.

    Tree spread represents disagreement among ensemble trees.
    It is not a calibrated prediction interval or probability.
    """

    if not MODEL_PATH.exists():
        raise FileNotFoundError("Multi-horizon model bundle is missing.")

    if not METRICS_PATH.exists():
        raise FileNotFoundError("Model evaluation metrics file is missing.")

    models = joblib.load(MODEL_PATH)

    with open(METRICS_PATH, "r", encoding="utf-8") as file:
        metrics = __import__("json").load(file)

    feature_values = _build_feature_row(
        current,
        recent_wave_heights,
        latitude,
        longitude,
    )

    history = np.asarray(recent_wave_heights[-24:], dtype=float)
    history_std = float(np.std(history, ddof=1))

    results = []

    for horizon in ("3h", "6h", "12h", "24h"):
        if horizon not in models:
            continue

        bundle = models[horizon]
        model = bundle["model"]
        feature_columns = bundle["features"]

        row = pd.DataFrame([feature_values])
        missing = [
            column for column in feature_columns
            if column not in row.columns
        ]

        if missing:
            raise ValueError(
                f"Missing uncertainty features for {horizon}: {missing}"
            )

        X = row[feature_columns].replace(
            [np.inf, -np.inf],
            np.nan,
        )

        if X.isna().any().any():
            raise ValueError(
                f"Invalid uncertainty input for {horizon}."
            )

        estimators = getattr(model, "estimators_", None)

        if estimators is None or len(estimators) == 0:
            raise ValueError(
                f"Tree estimators unavailable for {horizon}."
            )

        tree_predictions = np.asarray(
            [
                max(0.0, float(tree.predict(X.to_numpy())[0]))
                for tree in estimators
            ],
            dtype=float,
        )

        tree_std = float(np.std(tree_predictions, ddof=1))
        tree_p10, tree_p90 = np.percentile(
            tree_predictions,
            [10, 90],
        )

        evaluation = metrics.get(horizon, {})
        ml_metrics = evaluation.get("ml", evaluation)

        historical_rmse = ml_metrics.get("rmse")
        historical_mae = ml_metrics.get("mae")

        results.append({
            "horizon_hours": int(horizon[:-1]),
            "tree_count": len(estimators),
            "tree_prediction_std_m": round(tree_std, 4),
            "tree_spread_p10_m": round(float(tree_p10), 3),
            "tree_spread_p90_m": round(float(tree_p90), 3),
            "historical_rmse_m": (
                round(float(historical_rmse), 4)
                if historical_rmse is not None else None
            ),
            "historical_mae_m": (
                round(float(historical_mae), 4)
                if historical_mae is not None else None
            ),
            "recent_wave_std_24h_m": round(history_std, 4),
        })

    return {
        "status": "success",
        "method": "Experimental ensemble disagreement diagnostics",
        "interpretation": (
            "Tree spread measures disagreement among model trees. "
            "Historical RMSE describes past test-set error. "
            "Recent wave variability describes the preceding 24-hour "
            "input history. These are separate indicators."
        ),
        "calibrated_interval_available": False,
        "confidence_probability_available": False,
        "horizons": results,
        "limitations": [
            "Tree spread is not a calibrated prediction interval.",
            "Historical test errors are not guaranteed live errors.",
            "No confidence probability or guaranteed coverage is provided.",
            "Input history comes from marine model data, not direct buoy observations.",
        ],
    }

