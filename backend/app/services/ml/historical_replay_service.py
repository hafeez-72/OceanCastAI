from pathlib import Path
from datetime import datetime

import pandas as pd

from app.services.ml.multi_horizon_predict_service import predict_multi_horizon
from app.services.ml.explainability_service import explain_multi_horizon


ROOT = Path(__file__).resolve().parents[3]
DATA_DIR = ROOT / "data" / "ml"

REGIONS = {
    "andaman_sea": "andaman_sea_history.csv",
    "arabian_sea": "arabian_sea_history.csv",
    "bay_of_bengal": "bay_of_bengal_history.csv",
    "goa_coast": "goa_coast_history.csv",
    "lakshadweep": "lakshadweep_history.csv",
}


def run_historical_replay(region="goa_coast", timestamp=None):
    if region not in REGIONS:
        raise ValueError("Unsupported region. Choose one of: " + ", ".join(REGIONS))

    path = DATA_DIR / REGIONS[region]
    if not path.exists():
        raise FileNotFoundError(f"Historical dataset unavailable for {region}.")

    df = pd.read_csv(path)

    required = [
        "time", "wave_height", "wave_period", "wave_direction",
        "wind_wave_height", "wind_wave_period", "wind_wave_direction",
        "swell_wave_height", "swell_wave_period", "swell_wave_direction",
        "latitude", "longitude",
    ]

    missing = [c for c in required if c not in df.columns]
    if missing:
        raise ValueError(f"Dataset missing required columns: {missing}")

    df["time"] = pd.to_datetime(df["time"], errors="coerce")
    df = df.dropna(subset=["time"]).sort_values("time").reset_index(drop=True)

    if len(df) < 50:
        raise ValueError("Dataset is too small for historical replay.")

    if timestamp:
        selected_time = pd.to_datetime(timestamp, errors="coerce")
        if pd.isna(selected_time):
            raise ValueError("Invalid timestamp parameter.")

        index = (df["time"] - selected_time).abs().idxmin()

        if abs((df.loc[index, "time"] - selected_time).total_seconds()) > 3600:
            raise ValueError("Requested timestamp not found near dataset observations.")
    else:
        index = len(df) - 25

    if index < 24:
        raise ValueError("Selected timestamp has fewer than 24 preceding observations.")

    if index + 24 >= len(df):
        raise ValueError("Selected timestamp lacks future actual values for 24-hour comparison.")

    current_row = df.iloc[index]
    history_rows = df.iloc[index - 24:index]

    current = current_row[required].to_dict()
    recent_heights = history_rows["wave_height"].astype(float).tolist()

    latitude = float(current_row["latitude"])
    longitude = float(current_row["longitude"])

    result = predict_multi_horizon(
        current=current,
        recent_wave_heights=recent_heights,
        latitude=latitude,
        longitude=longitude,
    )

    # Explain the same input used by the prediction models.
    explainability = explain_multi_horizon(
        current=current,
        recent_wave_heights=recent_heights,
        latitude=latitude,
        longitude=longitude,
    )

    comparisons = []

    for item in result["predictions"]:
        h = item["horizon_hours"]
        future_index = index + h
        actual_row = df.iloc[future_index]

        comparisons.append({
            "horizon_hours": h,
            "prediction_m": item["predicted_wave_height_m"],
            "actual_m": round(float(actual_row["wave_height"]), 3),
            "actual_timestamp": actual_row["time"].isoformat(),
            "absolute_error_m": round(
                abs(item["predicted_wave_height_m"] - float(actual_row["wave_height"])),
                3,
            ),
        })

    latest_time = df["time"].max()
    now = datetime.now()

    age_hours = max(
        0.0,
        (now - latest_time.to_pydatetime()).total_seconds() / 3600,
    )

    return {
        "status": "success",
        "replay_mode": True,
        "region": region,
        "region_dataset": path.name,
        "selected_timestamp": current_row["time"].isoformat(),
        "dataset_latest_timestamp": latest_time.isoformat(),
        "dataset_observation_count": int(len(df)),
        "data_age_hours": round(age_hours, 1),
        "data_freshness": "stale" if age_hours > 48 else "recent",
        "location": {
            "latitude": latitude,
            "longitude": longitude,
        },
        "prediction": result,
        "explainability": explainability,
        "historical_comparison": comparisons,
        "disclaimer": (
            "Historical experimental replay only. These results are not live forecasts "
            "and must not be used as a substitute for official marine safety guidance."
        ),
    }