from pathlib import Path
import joblib
import numpy as np
import pandas as pd

from sklearn.ensemble import (
    ExtraTreesRegressor,
    RandomForestRegressor,
    GradientBoostingRegressor,
)
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

ROOT = Path(__file__).resolve().parents[3]
DATA_DIR = ROOT / "data" / "ml"
MODEL_DIR = ROOT / "models"

MODEL_DIR.mkdir(parents=True, exist_ok=True)

FEATURES = [
    "wave_height",
    "wave_period",
    "wave_direction_sin",
    "wave_direction_cos",
    "wind_wave_height",
    "wind_wave_period",
    "wind_wave_direction_sin",
    "wind_wave_direction_cos",
    "swell_wave_height",
    "swell_wave_period",
    "swell_wave_direction_sin",
    "swell_wave_direction_cos",
    "latitude",
    "longitude",
    "hour_sin",
    "hour_cos",
    "day_sin",
    "day_cos",
]

TARGET = "target_wave_3h"


def direction_features(df, column):
    if column not in df.columns:
        df[column] = np.nan

    radians = np.deg2rad(df[column])

    df[f"{column}_sin"] = np.sin(radians)
    df[f"{column}_cos"] = np.cos(radians)


def load_dataset():
    files = list(DATA_DIR.glob("*_history.csv"))

    if not files:
        raise FileNotFoundError(
            f"No historical CSV files found in {DATA_DIR}. "
            "Run download_history.py first."
        )

    frames = []

    for file in files:
        df = pd.read_csv(file)
        frames.append(df)

    data = pd.concat(frames, ignore_index=True)

    data["time"] = pd.to_datetime(
        data["time"],
        errors="coerce"
    )

    data = data.dropna(subset=["time"])
    data = data.sort_values(["location", "time"])

    # Ensure requested feature columns exist
    numeric_columns = [
        "wave_height",
        "wave_period",
        "wave_direction",
        "wind_wave_height",
        "wind_wave_period",
        "wind_wave_direction",
        "swell_wave_height",
        "swell_wave_period",
        "swell_wave_direction",
        "latitude",
        "longitude",
    ]

    for column in numeric_columns:
        if column not in data.columns:
            data[column] = np.nan

    # Direction encoding avoids the 0° / 360° discontinuity
    direction_features(data, "wave_direction")
    direction_features(data, "wind_wave_direction")
    direction_features(data, "swell_wave_direction")

    # Time-based features
    hour = data["time"].dt.hour
    day = data["time"].dt.dayofyear

    data["hour_sin"] = np.sin(2 * np.pi * hour / 24)
    data["hour_cos"] = np.cos(2 * np.pi * hour / 24)

    data["day_sin"] = np.sin(2 * np.pi * day / 365)
    data["day_cos"] = np.cos(2 * np.pi * day / 365)

    # Target: wave height three hours in the future
    data[TARGET] = (
        data.groupby("location")["wave_height"].shift(-3)
    )

    data = data.dropna(subset=[TARGET])
    data = data.sort_values("time").reset_index(drop=True)

    # Remove rows without the current wave observation
    data = data.dropna(subset=["wave_height"])

    return data


def main():
    print("=" * 55)
    print("OCEANCAST AI - ML MODEL TRAINING")
    print("=" * 55)

    data = load_dataset()

    print(f"Dataset rows: {len(data)}")
    print(f"Locations: {data['location'].nunique()}")

    X = data[FEATURES].copy()
    y = data[TARGET].copy()

    # Fill missing features using training data medians
    X = X.replace([np.inf, -np.inf], np.nan)
    medians = X.median()
    X = X.fillna(medians)

    # Chronological split, not random, to reduce temporal leakage
    split_index = int(len(data) * 0.80)

    X_train = X.iloc[:split_index]
    X_test = X.iloc[split_index:]

    y_train = y.iloc[:split_index]
    y_test = y.iloc[split_index:]

    models = {
        "Extra Trees": ExtraTreesRegressor(
            n_estimators=150,
            max_depth=18,
            min_samples_leaf=2,
            random_state=42,
            n_jobs=-1,
        ),
        "Random Forest": RandomForestRegressor(
            n_estimators=120,
            max_depth=16,
            min_samples_leaf=2,
            random_state=42,
            n_jobs=-1,
        ),
        "Gradient Boosting": GradientBoostingRegressor(
            n_estimators=100,
            max_depth=3,
            learning_rate=0.05,
            random_state=42,
        ),
    }

    results = []
    trained_models = {}

    for name, model in models.items():
        print(f"\nTraining {name}...")

        model.fit(X_train, y_train)
        predictions = model.predict(X_test)

        mae = mean_absolute_error(y_test, predictions)
        rmse = np.sqrt(mean_squared_error(y_test, predictions))
        r2 = r2_score(y_test, predictions)

        results.append({
            "model": name,
            "MAE": mae,
            "RMSE": rmse,
            "R2": r2,
        })

        trained_models[name] = model

        print(f"MAE:  {mae:.4f} m")
        print(f"RMSE: {rmse:.4f} m")
        print(f"R2:   {r2:.4f}")

    results_df = pd.DataFrame(results).sort_values("RMSE")

    print("\n" + "=" * 55)
    print("MODEL COMPARISON")
    print("=" * 55)

    print(results_df.to_string(index=False))

    best_name = results_df.iloc[0]["model"]
    best_model = trained_models[best_name]

    bundle = {
        "model": best_model,
        "model_name": best_name,
        "features": FEATURES,
        "medians": medians.to_dict(),
        "metrics": results_df.to_dict(orient="records"),
        "target": TARGET,
        "forecast_horizon_hours": 3,
    }

    model_path = MODEL_DIR / "wave_prediction_model.joblib"
    metrics_path = MODEL_DIR / "model_metrics.csv"

    joblib.dump(bundle, model_path)
    results_df.to_csv(metrics_path, index=False)

    print("\nBEST MODEL:", best_name)
    print("Saved model:", model_path)
    print("Saved metrics:", metrics_path)
    print("\nTraining completed.")


if __name__ == "__main__":
    main()