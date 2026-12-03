from pathlib import Path
import json
import warnings

import joblib
import numpy as np
import pandas as pd

from sklearn.ensemble import ExtraTreesRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

warnings.filterwarnings("ignore")


# =========================================================
# OCEANCAST AI - MULTI HORIZON TRAINING ENGINE
# =========================================================

ROOT = Path(__file__).resolve().parents[3]

DATA_DIR = ROOT / "data" / "ml"
MODEL_DIR = ROOT / "models"

MODEL_DIR.mkdir(parents=True, exist_ok=True)

HORIZONS = [3, 6, 12, 24]

CSV_FILES = [
    "andaman_sea_history.csv",
    "bay_of_bengal_history.csv",
    "goa_coast_history.csv",
    "lakshadweep_history.csv",
    "arabian_sea_history.csv",
]

MODEL_OUTPUT = MODEL_DIR / "multi_horizon_models.joblib"
METRICS_OUTPUT = MODEL_DIR / "multi_horizon_metrics.json"

NUMERIC_FEATURES = [
    "wave_height",
    "wave_period",
    "wind_wave_height",
    "wind_wave_period",
    "swell_wave_height",
    "swell_wave_period",
    "latitude",
    "longitude",
]

DIRECTION_COLUMNS = [
    "wave_direction",
    "wind_wave_direction",
    "swell_wave_direction",
]

LAGS = [1, 3, 6, 12, 24]


# =========================================================
# DATA LOADING
# =========================================================

def load_dataset():
    """Load and combine available regional datasets."""

    frames = []

    print("\nLoading regional historical datasets...")

    for filename in CSV_FILES:
        path = DATA_DIR / filename

        if not path.exists():
            print(f"[SKIP] Missing file: {filename}")
            continue

        df = pd.read_csv(path)

        if "time" not in df.columns or "wave_height" not in df.columns:
            print(f"[SKIP] Invalid dataset: {filename}")
            continue

        df["time"] = pd.to_datetime(
            df["time"], errors="coerce"
        )

        df["wave_height"] = pd.to_numeric(
            df["wave_height"], errors="coerce"
        )

        if "location" not in df.columns:
            df["location"] = filename.replace(
                "_history.csv", ""
            )

        # Convert available numeric variables.
        for column in NUMERIC_FEATURES + DIRECTION_COLUMNS:
            if column in df.columns:
                df[column] = pd.to_numeric(
                    df[column], errors="coerce"
                )

        df.dropna(
            subset=["time", "wave_height"],
            inplace=True,
        )

        df.sort_values("time", inplace=True)
        df.reset_index(drop=True, inplace=True)

        frames.append(df)

        print(
            f"[LOADED] {filename}: "
            f"{len(df)} records"
        )

    if not frames:
        raise RuntimeError(
            "No valid historical CSV files found."
        )

    combined = pd.concat(
        frames, ignore_index=True
    )

    combined.sort_values(
        ["location", "time"],
        inplace=True,
    )

    combined.reset_index(drop=True, inplace=True)

    print("\nCombined dataset:", combined.shape)

    return combined


# =========================================================
# FEATURE ENGINEERING
# =========================================================

def create_features(df):
    """Create time, direction, lag and rolling features."""

    df = df.copy()

    df.sort_values(
        ["location", "time"],
        inplace=True,
    )

    df.reset_index(drop=True, inplace=True)

    # -----------------------------------------------------
    # Time features
    # -----------------------------------------------------

    df["hour"] = df["time"].dt.hour
    df["day_of_year"] = df["time"].dt.dayofyear
    df["month"] = df["time"].dt.month

    df["hour_sin"] = np.sin(
        2 * np.pi * df["hour"] / 24
    )

    df["hour_cos"] = np.cos(
        2 * np.pi * df["hour"] / 24
    )

    df["day_sin"] = np.sin(
        2 * np.pi * df["day_of_year"] / 365.25
    )

    df["day_cos"] = np.cos(
        2 * np.pi * df["day_of_year"] / 365.25
    )

    # -----------------------------------------------------
    # Direction features
    # Circular direction is converted to sine/cosine.
    # -----------------------------------------------------

    for column in DIRECTION_COLUMNS:

        if column in df.columns:

            radians = np.deg2rad(
                df[column]
            )

            df[f"{column}_sin"] = np.sin(
                radians
            )

            df[f"{column}_cos"] = np.cos(
                radians
            )

            df.drop(
                columns=[column],
                inplace=True,
            )

    # -----------------------------------------------------
    # Wave-height lag features
    # -----------------------------------------------------

    grouped_wave = df.groupby(
        "location"
    )["wave_height"]

    for lag in LAGS:

        df[f"wave_lag_{lag}h"] = (
            grouped_wave.shift(lag)
        )

    # -----------------------------------------------------
    # Rolling statistics
    # These use previous observations only.
    # -----------------------------------------------------

    df["wave_rolling_mean_6h"] = (
        grouped_wave.transform(
            lambda s: s.shift(1)
            .rolling(6, min_periods=6)
            .mean()
        )
    )

    df["wave_rolling_mean_12h"] = (
        grouped_wave.transform(
            lambda s: s.shift(1)
            .rolling(12, min_periods=12)
            .mean()
        )
    )

    df["wave_rolling_std_12h"] = (
        grouped_wave.transform(
            lambda s: s.shift(1)
            .rolling(12, min_periods=12)
            .std()
        )
    )

    return df


# =========================================================
# METRIC CALCULATION
# =========================================================

def calculate_metrics(actual, predicted):

    mae = float(
        mean_absolute_error(
            actual, predicted
        )
    )

    rmse = float(
        np.sqrt(
            mean_squared_error(
                actual, predicted
            )
        )
    )

    if len(actual) >= 2:

        r2 = float(
            r2_score(
                actual, predicted
            )
        )

    else:
        r2 = None

    return {
        "mae": round(mae, 4),
        "rmse": round(rmse, 4),
        "r2": (
            round(r2, 4)
            if r2 is not None
            else None
        ),
    }


# =========================================================
# TRAINING ENGINE
# =========================================================

def main():

    print("=" * 65)
    print("OCEANCAST AI - MULTI-HORIZON ML TRAINING")
    print("=" * 65)

    raw = load_dataset()

    print("\nCreating time-series features...")

    featured = create_features(raw)

    print(
        "Feature dataset:",
        featured.shape
    )

    # -----------------------------------------------------
    # Chronological cutoff
    # -----------------------------------------------------

    unique_times = np.sort(
        featured["time"]
        .dropna()
        .unique()
    )

    if len(unique_times) < 100:

        raise RuntimeError(
            "Insufficient timestamps for chronological evaluation."
        )

    split_index = int(
        len(unique_times) * 0.80
    )

    cutoff_time = pd.Timestamp(
        unique_times[split_index]
    )

    print("\nChronological split:")
    print("Training period before:", cutoff_time)
    print("Testing period from:", cutoff_time)

    all_models = {}
    all_metrics = {}

    # =====================================================
    # TRAIN EACH HORIZON
    # =====================================================

    for horizon in HORIZONS:

        print("\n" + "=" * 65)

        print(
            f"TRAINING {horizon}-HOUR FORECAST MODEL"
        )

        print("=" * 65)

        dataset = featured.copy()

        # -------------------------------------------------
        # Create future target
        # -------------------------------------------------

        grouped = dataset.groupby(
            "location"
        )

        dataset["target_wave_height"] = (
            grouped["wave_height"]
            .shift(-horizon)
        )

        dataset["target_time"] = (
            grouped["time"]
            .shift(-horizon)
        )

        # Remove rows without future target.
        dataset.dropna(
            subset=[
                "target_wave_height",
                "target_time",
            ],
            inplace=True,
        )

        # -------------------------------------------------
        # Select features
        # -------------------------------------------------

        excluded_columns = [
            "time",
            "location",
            "target_time",
            "target_wave_height",
        ]

        feature_columns = [
            column
            for column in dataset.columns
            if column not in excluded_columns
        ]

        # Remove rows containing incomplete features.
        dataset.dropna(
            subset=feature_columns,
            inplace=True,
        )

        # -------------------------------------------------
        # Chronological train/test split
        # Train targets must also be before cutoff.
        # -------------------------------------------------

        train = dataset[
            (dataset["time"] < cutoff_time)
            & (
                dataset["target_time"]
                < cutoff_time
            )
        ].copy()

        test = dataset[
            dataset["time"] >= cutoff_time
        ].copy()

        # Keep test samples with valid future targets.
        test.dropna(
            subset=[
                "target_wave_height",
                "target_time",
            ],
            inplace=True,
        )

        print(
            "Training samples:",
            len(train)
        )

        print(
            "Testing samples:",
            len(test)
        )

        print(
            "Features:",
            len(feature_columns)
        )

        if len(train) < 100:

            print(
                "[WARNING] Training sample count is low."
            )

        if len(test) < 30:

            print(
                "[WARNING] Test sample count is low."
            )

        if len(train) < 20 or len(test) < 5:

            print(
                f"[SKIP] Insufficient data for {horizon}h."
            )

            continue

        # -------------------------------------------------
        # Model
        # -------------------------------------------------

        X_train = train[
            feature_columns
        ]

        y_train = train[
            "target_wave_height"
        ]

        X_test = test[
            feature_columns
        ]

        y_test = test[
            "target_wave_height"
        ]

        model = ExtraTreesRegressor(
            n_estimators=160,
            max_depth=12,
            min_samples_leaf=2,
            max_features=0.9,
            random_state=42,
            n_jobs=-1,
        )

        print("\nTraining model...")

        model.fit(
            X_train,
            y_train,
        )

        # -------------------------------------------------
        # ML prediction
        # -------------------------------------------------

        predictions = model.predict(
            X_test
        )

        ml_metrics = calculate_metrics(
            y_test,
            predictions,
        )

        print("\nML MODEL RESULTS")

        print(
            "MAE:",
            ml_metrics["mae"],
            "m",
        )

        print(
            "RMSE:",
            ml_metrics["rmse"],
            "m",
        )

        print(
            "R2:",
            ml_metrics["r2"],
        )

        # -------------------------------------------------
        # Persistence baseline
        # Current wave height used as future estimate.
        # -------------------------------------------------

        baseline_predictions = (
            test["wave_height"].values
        )

        baseline_metrics = (
            calculate_metrics(
                y_test,
                baseline_predictions,
            )
        )

        print("\nPERSISTENCE BASELINE")

        print(
            "MAE:",
            baseline_metrics["mae"],
            "m",
        )

        print(
            "RMSE:",
            baseline_metrics["rmse"],
            "m",
        )

        print(
            "R2:",
            baseline_metrics["r2"],
        )

        # -------------------------------------------------
        # Save model in bundle
        # -------------------------------------------------

        all_models[
            f"{horizon}h"
        ] = {
            "model": model,
            "features": feature_columns,
            "horizon_hours": horizon,
        }

        all_metrics[
            f"{horizon}h"
        ] = {
            "ml": ml_metrics,
            "persistence_baseline": (
                baseline_metrics
            ),
            "train_samples": len(train),
            "test_samples": len(test),
            "feature_count": len(
                feature_columns
            ),
            "cutoff_time": str(
                cutoff_time
            ),
        }

    # =====================================================
    # SAVE MODELS AND METRICS
    # =====================================================

    if not all_models:

        raise RuntimeError(
            "No models were trained. "
            "Check dataset size and timestamps."
        )

    joblib.dump(
        all_models,
        MODEL_OUTPUT,
    )

    with open(
        METRICS_OUTPUT,
        "w",
        encoding="utf-8",
    ) as file:

        json.dump(
            all_metrics,
            file,
            indent=2,
        )

    # =====================================================
    # FINAL SUMMARY
    # =====================================================

    print("\n" + "=" * 65)

    print(
        "MULTI-HORIZON TRAINING COMPLETED"
    )

    print("=" * 65)

    print(
        "Trained horizons:",
        list(all_models.keys()),
    )

    print(
        "\nModels saved to:"
    )

    print(
        MODEL_OUTPUT
    )

    print(
        "\nMetrics saved to:"
    )

    print(
        METRICS_OUTPUT
    )

    print("=" * 65)


# =========================================================
# ENTRY POINT
# =========================================================

if __name__ == "__main__":
    main()