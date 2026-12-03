from typing import Any


def _number(value: Any):
    try:
        if value is None:
            return None

        number = float(value)

        if not (number == number and abs(number) != float("inf")):
            return None

        return number
    except (TypeError, ValueError):
        return None


def _maximum(rows, key):
    values = [
        value
        for row in rows
        if (value := _number(row.get(key))) is not None
    ]
    return max(values) if values else None


def _pressure_drop(rows):
    values = [
        value
        for row in rows
        if (value := _number(row.get("pressure_msl"))) is not None
    ]

    if len(values) < 8:
        return None

    first = sum(values[:4]) / 4
    last = sum(values[-4:]) / 4
    return round(first - last, 2)


def _factor(value, thresholds):
    if value is None:
        return None

    points = 0
    for threshold, score in thresholds:
        if value >= threshold:
            points = score

    return points


def assess_storm_risk(forecast_data: dict):
    """
    Experimental, rule-based marine condition assessment.
    This is not a storm probability, cyclone forecast, or official warning.
    """

    rows = forecast_data.get("forecast", [])

    if not rows:
        return {
            "status": "insufficient_data",
            "message": "No forecast rows are available for assessment.",
            "risk_score": None,
            "risk_level": "Insufficient Data",
            "factors": [],
            "disclaimer": (
                "Experimental informational assessment only. "
                "Not an official storm warning or navigation guidance."
            ),
        }

    wave = _maximum(rows, "wave_height")
    wind = _maximum(rows, "wind_speed_10m")
    gust = _maximum(rows, "wind_gusts_10m")
    swell = _maximum(rows, "swell_wave_height")
    rain = _maximum(rows, "precipitation")
    pressure_drop = _pressure_drop(rows)

    definitions = [
        (
            "Wave height",
            wave,
            "m",
            30,
            [(1, 8), (2, 16), (3, 24), (4, 30)],
            "wave_height",
        ),
        (
            "Wind speed",
            wind,
            "km/h",
            25,
            [(30, 8), (40, 15), (50, 20), (60, 25)],
            "wind_speed_10m",
        ),
        (
            "Wind gusts",
            gust,
            "km/h",
            15,
            [(40, 4), (50, 8), (65, 12), (80, 15)],
            "wind_gusts_10m",
        ),
        (
            "Swell height",
            swell,
            "m",
            15,
            [(1, 4), (2, 8), (3, 12), (4, 15)],
            "swell_wave_height",
        ),
        (
            "Hourly precipitation",
            rain,
            "mm",
            10,
            [(2, 4), (5, 7), (10, 10)],
            "precipitation",
        ),
        (
            "Pressure trend",
            pressure_drop,
            "hPa drop",
            5,
            [(1, 1), (2, 3), (3, 4), (5, 5)],
            "pressure_msl",
        ),
    ]

    factors = []
    earned_points = 0
    available_points = 0
    drivers = []

    for name, value, unit, weight, thresholds, source_key in definitions:
        points = _factor(value, thresholds)

        factors.append({
            "name": name,
            "value": round(value, 2) if value is not None else None,
            "unit": unit,
            "score": points,
            "maximum_score": weight,
            "available": value is not None,
        })

        if points is not None:
            earned_points += points
            available_points += weight

            if points > 0:
                drivers.append(name)

    available_factors = sum(
        factor["available"] for factor in factors
    )

    if available_factors < 2 or available_points == 0:
        score = None
        level = "Insufficient Data"
        status = "insufficient_data"
    else:
        score = round(
            (earned_points / available_points) * 100
        )

        if score < 25:
            level = "Low"
        elif score < 50:
            level = "Moderate"
        elif score < 75:
            level = "Elevated"
        else:
            level = "High"

        status = "success"

    return {
        "status": status,
        "engine": "OceanCast Experimental Marine Risk Engine",
        "assessment_window_hours": 24,
        "method": (
            "Rule-based weighted assessment using the maximum available "
            "forecast values over the 24-hour window. Different factor "
            "maxima may occur at different times."
        ),
        "risk_score": score,
        "risk_level": level,
        "data_coverage": {
            "available_factors": available_factors,
            "total_factors": len(factors),
        },
        "peak_conditions": {
            "maximum_wave_height_m": round(wave, 2) if wave is not None else None,
            "maximum_wind_speed_kmh": round(wind, 2) if wind is not None else None,
            "maximum_wind_gusts_kmh": round(gust, 2) if gust is not None else None,
            "maximum_swell_height_m": round(swell, 2) if swell is not None else None,
            "maximum_hourly_precipitation_mm": round(rain, 2) if rain is not None else None,
            "estimated_pressure_drop_hpa": pressure_drop,
        },
        "factors": factors,
        "risk_drivers": drivers,
        "disclaimer": (
            "This is an experimental, project-defined indicator based on "
            "forecast model data. It is not a storm probability, cyclone "
            "prediction, official weather warning, or navigation/safety "
            "decision rating. Check official meteorological and maritime "
            "alerts for real-world decisions."
        ),
        "sources": forecast_data.get("sources", []),
        "generated_at": forecast_data.get("generated_at"),
    }
