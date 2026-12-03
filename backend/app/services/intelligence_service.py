from typing import Any


def safe_number(value: Any):
    """Safely convert a value into a number."""
    if value is None:
        return None

    try:
        number = float(value)

        if number != number:
            return None

        return number
    except (TypeError, ValueError):
        return None


def classify_wave_height(height):
    if height is None:
        return "Unknown"
    if height < 0.5:
        return "Calm"
    if height < 1.25:
        return "Slight"
    if height < 2.5:
        return "Moderate"
    if height < 4.0:
        return "Rough"
    return "Very Rough"


def classify_wind_speed(speed):
    if speed is None:
        return "Unknown"
    if speed < 10:
        return "Light"
    if speed < 20:
        return "Moderate"
    if speed < 35:
        return "Strong"
    if speed < 50:
        return "Very Strong"
    return "Extreme"


def calculate_condition_index(wave_height, wind_speed):
    """
    Informational index only.
    This is NOT a navigation or safety rating.
    """

    if wave_height is None and wind_speed is None:
        return None

    wave_score = (
        min(wave_height / 6.0 * 100, 100)
        if wave_height is not None
        else None
    )

    wind_score = (
        min(wind_speed / 80.0 * 100, 100)
        if wind_speed is not None
        else None
    )

    if wave_score is None:
        return round(wind_score)

    if wind_score is None:
        return round(wave_score)

    return round(wave_score * 0.7 + wind_score * 0.3)


def classify_index(index):
    if index is None:
        return "Insufficient Data"
    if index < 20:
        return "Lower Intensity"
    if index < 40:
        return "Moderate Intensity"
    if index < 60:
        return "Elevated Intensity"
    if index < 80:
        return "High Intensity"
    return "Very High Intensity"


def detect_wave_trend(forecast):
    values = []

    for row in forecast[:12]:
        value = safe_number(row.get("wave_height"))
        if value is not None:
            values.append(value)

    if len(values) < 6:
        return {
            "trend": "Insufficient Data",
            "change_m": None,
            "description": "Not enough wave forecast values to estimate a trend.",
        }

    first_group = values[:3]
    second_group = values[3:6]

    first_average = sum(first_group) / len(first_group)
    second_average = sum(second_group) / len(second_group)
    change = second_average - first_average

    if change > 0.15:
        trend = "Increasing"
        description = "Forecast wave height is increasing during the comparison period."
    elif change < -0.15:
        trend = "Decreasing"
        description = "Forecast wave height is decreasing during the comparison period."
    else:
        trend = "Stable"
        description = "Forecast wave height is relatively stable during the comparison period."

    return {
        "trend": trend,
        "change_m": round(change, 2),
        "description": description,
    }


def analyze_forecast(forecast_data):
    forecast = forecast_data.get("forecast", [])

    if not forecast:
        return {
            "status": "insufficient_data",
            "analysis": {},
            "insights": [],
            "report": "Forecast data is unavailable.",
        }

    waves = []
    winds = []
    periods = []
    temperatures = []

    for row in forecast:
        wave = safe_number(row.get("wave_height"))
        wind = safe_number(row.get("wind_speed_10m"))
        period = safe_number(row.get("wave_period"))
        temp = safe_number(row.get("sea_surface_temperature"))

        if wave is not None:
            waves.append(wave)
        if wind is not None:
            winds.append(wind)
        if period is not None:
            periods.append(period)
        if temp is not None:
            temperatures.append(temp)

    max_wave = max(waves) if waves else None
    avg_wave = sum(waves) / len(waves) if waves else None

    max_wind = max(winds) if winds else None
    avg_wind = sum(winds) / len(winds) if winds else None

    avg_period = sum(periods) / len(periods) if periods else None
    avg_temp = sum(temperatures) / len(temperatures) if temperatures else None

    wave_category = classify_wave_height(max_wave)
    wind_category = classify_wind_speed(max_wind)

    index = calculate_condition_index(max_wave, max_wind)
    index_category = classify_index(index)

    trend = detect_wave_trend(forecast)

    insights = []

    if max_wave is not None:
        insights.append(
            f"Maximum forecast wave height is {max_wave:.2f} m "
            f"({wave_category} classification)."
        )

    if max_wind is not None:
        insights.append(
            f"Maximum forecast wind speed is {max_wind:.1f} km/h "
            f"({wind_category} classification)."
        )

    insights.append(trend["description"])

    if avg_period is not None:
        insights.append(
            f"Average wave period is {avg_period:.1f} seconds."
        )

    if avg_temp is not None:
        insights.append(
            f"Average sea surface temperature is {avg_temp:.1f} °C."
        )

    report = " ".join(insights)

    return {
        "status": "success",
        "engine": "OceanCast Rule-Based Intelligence Engine",
        "analysis": {
            "maximum_wave_height_m": round(max_wave, 2) if max_wave is not None else None,
            "average_wave_height_m": round(avg_wave, 2) if avg_wave is not None else None,
            "wave_category": wave_category,
            "maximum_wind_speed_kmh": round(max_wind, 2) if max_wind is not None else None,
            "average_wind_speed_kmh": round(avg_wind, 2) if avg_wind is not None else None,
            "wind_category": wind_category,
            "average_wave_period_s": round(avg_period, 2) if avg_period is not None else None,
            "average_sea_temperature_c": round(avg_temp, 2) if avg_temp is not None else None,
            "condition_index": index,
            "condition_index_category": index_category,
            "wave_trend": trend,
        },
        "insights": insights,
        "report": report,
        "disclaimer": (
            "Automated interpretation of model forecast data. "
            "This index is informational and is not a navigation, "
            "safety, or emergency decision rating."
        ),
    }