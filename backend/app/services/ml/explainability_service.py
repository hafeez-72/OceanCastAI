from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import shap

from app.services.ml.multi_horizon_predict_service import (
    MODEL_PATH,
    _build_feature_row,
)


FEATURE_LABELS = {
    "wave_height": "Current wave height",
    "wave_period": "Wave period",
    "wind_wave_height": "Wind wave height",
    "wind_wave_period": "Wind wave period",
    "swell_wave_height": "Swell wave height",
    "swell_wave_period": "Swell wave period",
    "latitude": "Latitude",
    "longitude": "Longitude",
    "hour": "Hour of day",
    "day_of_year": "Day of year",
    "month": "Month",
    "wave_lag_1h": "Wave height 1 hour earlier",
    "wave_lag_3h": "Wave height 3 hours earlier",
    "wave_lag_6h": "Wave height 6 hours earlier",
    "wave_lag_12h": "Wave height 12 hours earlier",
    "wave_lag_24h": "Wave height 24 hours earlier",
    "wave_rolling_mean_6h": "6-hour average wave height",
    "wave_rolling_mean_12h": "12-hour average wave height",
    "wave_rolling_std_12h": "12-hour wave-height variability",
    "swell_wave": "Swell wave height (compatibility feature)",
}


def explain_multi_horizon(
    current,
    recent_wave_heights,
    latitude,
    longitude,
    top_n=8,
):
    """
    Explain the four experimental Extra Trees predictions using SHAP.

    Positive SHAP values indicate a contribution that increases the
    model output. Negative values indicate a contribution that
    decreases the model output. These are model contributions,
    not physical causal relationships.
    """

    if not MODEL_PATH.exists():
        raise FileNotFoundError("Multi-horizon model bundle is missing.")

    models = joblib.load(MODEL_PATH)

    feature_values = _build_feature_row(
        current=current,
        recent_wave_heights=recent_wave_heights,
        latitude=latitude,
        longitude=longitude,
    )

    explanations = []

    for horizon in ["3h", "6h", "12h", "24h"]:
        if horizon not in models:
            continue

        bundle = models[horizon]
        model = bundle["model"]
        feature_columns = bundle["features"]

        row = pd.DataFrame([feature_values])

        missing_columns = [
            column for column in feature_columns
            if column not in row.columns
        ]

        if missing_columns:
            raise ValueError(
                f"Missing SHAP input features for {horizon}: {missing_columns}"
            )

        X = row[feature_columns].replace(
            [np.inf, -np.inf],
            np.nan,
        )

        if X.isna().any().any():
            raise ValueError(
                f"Invalid SHAP input values for {horizon}."
            )

        explainer = shap.TreeExplainer(model)
        shap_values = explainer.shap_values(X)

        contributions = np.asarray(shap_values).reshape(-1)
        base_values = np.asarray(explainer.expected_value).reshape(-1)

        if len(contributions) != len(feature_columns):
            raise ValueError(
                f"Unexpected SHAP output size for {horizon}."
            )

        base_value = float(base_values[0])
        raw_prediction = float(model.predict(X)[0])

        ranked_features = []

        for index, feature in enumerate(feature_columns):
            contribution = float(contributions[index])
            feature_value = float(X.iloc[0][feature])

            ranked_features.append({
                "feature": feature,
                "label": FEATURE_LABELS.get(
                    feature,
                    feature.replace("_", " ").title(),
                ),
                "value": round(feature_value, 5),
                "shap_value": round(contribution, 6),
                "impact": (
                    "increases"
                    if contribution > 0
                    else "decreases"
                    if contribution < 0
                    else "neutral"
                ),
            })

        ranked_features.sort(
            key=lambda item: abs(item["shap_value"]),
            reverse=True,
        )

        explanations.append({
            "horizon_hours": int(horizon[:-1]),
            "base_value_m": round(base_value, 6),
            "model_output_m": round(raw_prediction, 6),
            "top_features": ranked_features[:top_n],
            "explanation_method": "SHAP TreeExplainer",
        })

    return {
        "status": "success",
        "method": "SHAP TreeExplainer",
        "interpretation": (
            "Positive contributions increase the model output relative "
            "to its baseline; negative contributions decrease it. "
            "These values explain model behaviour, not physical causes."
        ),
        "unit": "m",
        "explanations": explanations,
    }