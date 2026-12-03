import os
import requests
import pandas as pd

BASE_URL = "https://marine-api.open-meteo.com/v1/marine"

LOCATIONS = {
    "arabian_sea": {"latitude": 15.0, "longitude": 65.0},
    "goa_coast": {"latitude": 15.0, "longitude": 72.0},
    "bay_of_bengal": {"latitude": 15.0, "longitude": 88.0},
    "andaman_sea": {"latitude": 12.0, "longitude": 93.0},
    "lakshadweep": {"latitude": 10.0, "longitude": 72.0},
}

HOURLY_VARIABLES = [
    "wave_height",
    "wave_period",
    "wave_direction",
    "wind_wave_height",
    "wind_wave_period",
    "wind_wave_direction",
    "swell_wave_height",
    "swell_wave_period",
    "swell_wave_direction",
]

OUTPUT_DIR = "data/ml"
os.makedirs(OUTPUT_DIR, exist_ok=True)


def download_location(name, coords):
    params = {
        "latitude": coords["latitude"],
        "longitude": coords["longitude"],
        "hourly": ",".join(HOURLY_VARIABLES),
        "past_days": 30,
        "forecast_days": 0,
        "timezone": "UTC",
    }

    print(f"\nDownloading historical data: {name}")

    response = requests.get(
        BASE_URL,
        params=params,
        timeout=60
    )

    response.raise_for_status()
    payload = response.json()

    hourly = payload.get("hourly", {})
    if not hourly or "time" not in hourly:
        print(f"No hourly data returned for {name}")
        return

    df = pd.DataFrame(hourly)
    df["location"] = name
    df["latitude"] = coords["latitude"]
    df["longitude"] = coords["longitude"]

    output_path = os.path.join(
        OUTPUT_DIR,
        f"{name}_history.csv"
    )

    df.to_csv(output_path, index=False)

    print(f"Saved: {output_path}")
    print(f"Rows: {len(df)}")


def main():
    for name, coords in LOCATIONS.items():
        try:
            download_location(name, coords)
        except Exception as error:
            print(f"Failed for {name}: {error}")

    print("\nHistorical collection process finished.")


if __name__ == "__main__":
    main()