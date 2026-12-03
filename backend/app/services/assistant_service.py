from datetime import datetime


def safe_value(value, digits=1):
    if value is None:
        return "Unavailable"

    try:
        return round(float(value), digits)
    except (ValueError, TypeError):
        return "Unavailable"


def get_latest_conditions(forecast_data):
    rows = forecast_data.get("forecast", [])

    if not rows:
        return {}

    current = rows[0]

    return {
        "wave_height": safe_value(current.get("wave_height")),
        "wave_period": safe_value(current.get("wave_period")),
        "wave_direction": safe_value(current.get("wave_direction")),
        "wind_speed": safe_value(current.get("wind_speed_10m")),
        "wind_gust": safe_value(current.get("wind_gusts_10m")),
        "wind_direction": safe_value(current.get("wind_direction_10m")),
        "sea_temperature": safe_value(current.get("sea_surface_temperature")),
        "air_temperature": safe_value(current.get("temperature_2m")),
        "pressure": safe_value(current.get("pressure_msl")),
        "precipitation": safe_value(current.get("precipitation")),
        "swell_height": safe_value(current.get("swell_wave_height")),
        "swell_period": safe_value(current.get("swell_wave_period")),
        "ocean_current": safe_value(current.get("ocean_current_velocity")),
        "time": current.get("time", "Unavailable"),
    }


def classify_wave(height):
    if not isinstance(height, (int, float)):
        return "Unavailable"

    if height < 0.5:
        return "Calm"
    elif height < 1.25:
        return "Slight"
    elif height < 2.5:
        return "Moderate"
    elif height < 4:
        return "Rough"
    else:
        return "Very Rough"


def build_forecast_summary(forecast_data):
    rows = forecast_data.get("forecast", [])

    if not rows:
        return "Forecast data is currently unavailable."

    valid_waves = [
        row.get("wave_height")
        for row in rows
        if isinstance(row.get("wave_height"), (int, float))
    ]

    valid_winds = [
        row.get("wind_speed_10m")
        for row in rows
        if isinstance(row.get("wind_speed_10m"), (int, float))
    ]

    wave_max = max(valid_waves) if valid_waves else None
    wind_max = max(valid_winds) if valid_winds else None

    wave_min = min(valid_waves) if valid_waves else None

    return (
        f"Forecast contains {len(rows)} time entries. "
        f"Wave height ranges from {safe_value(wave_min)} m "
        f"to {safe_value(wave_max)} m. "
        f"Maximum forecast wind speed is {safe_value(wind_max)} km/h."
    )


def answer_question(question, forecast_data):
    question_lower = question.lower().strip()

    conditions = get_latest_conditions(forecast_data)
    forecast = forecast_data.get("forecast", [])

    if not forecast:
        return {
            "answer": "Marine forecast data is unavailable. Try refreshing the forecast first.",
            "context_used": False,
        }

    current_row = forecast[0]

    wave = current_row.get("wave_height")
    wind = current_row.get("wind_speed_10m")
    sea_temp = current_row.get("sea_surface_temperature")
    period = current_row.get("wave_period")

    # Greeting
    if any(word in question_lower for word in ["hello", "hi", "hey", "salam"]):
        answer = (
            "Hello! I'm OceanCast Marine Assistant. "
            "I can explain the selected location's wave conditions, "
            "wind, forecast patterns, sea temperature and marine variables. "
            "Ask me something about the current forecast."
        )

    # Wave questions
    elif any(word in question_lower for word in ["wave", "waves", "sea state", "samundar"]):
        if isinstance(wave, (int, float)):
            answer = (
                f"The latest forecast wave height is approximately {wave:.2f} metres. "
                f"The system classifies this as {classify_wave(wave)} conditions. "
                f"The forecast wave period is {safe_value(period)} seconds. "
                f"Wave conditions may change during the forecast period."
            )
        else:
            answer = "Wave height information is unavailable in the current forecast."

    # Wind
    elif any(word in question_lower for word in ["wind", "hawa", "gust"]):
        answer = (
            f"The forecast wind speed is {safe_value(wind)} km/h. "
            f"Wind gusts are {safe_value(current_row.get('wind_gusts_10m'))} km/h. "
            f"Wind direction is {safe_value(current_row.get('wind_direction_10m'), 0)} degrees. "
            "These are model forecast values, not direct measurements."
        )

    # Sea temperature
    elif any(word in question_lower for word in ["temperature", "temp", "warm", "cold"]):
        answer = (
            f"The forecast sea-surface temperature is {safe_value(sea_temp)} °C. "
            f"Air temperature is {safe_value(current_row.get('temperature_2m'))} °C. "
            "Temperature can vary with location, depth and time."
        )

    # Forecast summary
    elif any(word in question_lower for word in ["summary", "summarize", "overall", "condition", "report"]):
        answer = build_forecast_summary(forecast_data)

    # Trend / future
    elif any(word in question_lower for word in ["trend", "later", "future", "next", "increase", "decrease"]):
        valid_waves = [
            row.get("wave_height")
            for row in forecast
            if isinstance(row.get("wave_height"), (int, float))
        ]

        if len(valid_waves) >= 6:
            early_avg = sum(valid_waves[:3]) / 3
            later_avg = sum(valid_waves[-3:]) / 3

            difference = later_avg - early_avg

            if difference > 0.15:
                trend = "increasing"
            elif difference < -0.15:
                trend = "decreasing"
            else:
                trend = "relatively stable"

            answer = (
                f"The forecast wave pattern appears {trend}. "
                f"The average of the first forecast values is {early_avg:.2f} m, "
                f"while the average of the final values is {later_avg:.2f} m. "
                "This is a comparison of forecast values and is not a guarantee."
            )
        else:
            answer = "Not enough forecast points are available to analyze the wave trend."

    # Swell
    elif "swell" in question_lower:
        answer = (
            f"Forecast swell height is {safe_value(current_row.get('swell_wave_height'))} m "
            f"and swell period is {safe_value(current_row.get('swell_wave_period'))} seconds. "
            "Swell refers to wave energy that may have travelled away from its generating wind area."
        )

    # Current
    elif any(word in question_lower for word in ["current", "flow", "ocean current"]):
        answer = (
            f"Forecast ocean current velocity is "
            f"{safe_value(current_row.get('ocean_current_velocity'))}. "
            f"Current direction is {safe_value(current_row.get('ocean_current_direction'), 0)} degrees. "
            "Current data availability and units depend on the forecast provider."
        )

    # Health-related general info
    elif any(word in question_lower for word in ["dizzy", "dizziness", "health", "sick", "nausea"]):
        answer = (
            "If someone feels unwell around the sea, they should move to a safe resting area, "
            "avoid continuing an activity while dizzy, and tell a responsible person. "
            "Stay hydrated when appropriate. This assistant cannot diagnose symptoms or recommend medicines. "
            "Severe, persistent or unusual symptoms need professional medical help."
        )

    # Safety
    elif any(word in question_lower for word in ["safe", "safety", "danger", "risk", "swim", "boat"]):
        answer = (
            "OceanCast provides model-based marine information, not an official safety clearance. "
            "Wave and wind forecasts alone cannot determine whether swimming, boating or another "
            "activity is safe. Check local official warnings, conditions, restrictions and qualified guidance."
        )

    # Default
    else:
        answer = (
            "I can answer questions about the selected location's wave height, wave period, "
            "wind speed, gusts, sea temperature, swell, ocean current and forecast trends. "
            "Try asking: 'Summarize conditions', 'What is the wave height?', "
            "'How is the wind?', or 'What is the wave trend?'"
        )

    return {
        "answer": answer,
        "context_used": True,
        "location": forecast_data.get("location"),
        "current_conditions": conditions,
        "generated_at": datetime.utcnow().isoformat() + "Z",
        "disclaimer": (
            "Responses use external model forecast data. Forecasts can be uncertain "
            "and are not official marine safety advice."
        ),
    }