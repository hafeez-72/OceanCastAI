import time
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

import httpx

from app.services import marine_service as service


def marine_response(wave_height, sst=None):
    hourly = {
        "time": ["2026-12-15T20:00"],
        "wave_height": [wave_height],
        "wave_period": [8.5],
    }

    if sst is not None:
        hourly["sea_surface_temperature"] = [sst]

    return {
        "latitude": 15.25,
        "longitude": 73.75,
        "timezone": "Asia/Kolkata",
        "hourly_units": {"wave_height": "m"},
        "hourly": hourly,
    }


def weather_response():
    return {
        "latitude": 15.3,
        "longitude": 74.1,
        "hourly_units": {},
        "hourly": {
            "time": ["2026-12-15T20:00"],
            "wind_speed_10m": [10],
        },
    }
def sst_response():
    return {
        "hourly": {
            "time": ["2026-12-15T20:00"],
            "sea_surface_temperature": [28.6],
        },
    }


class MarineProviderErrorTests(unittest.IsolatedAsyncioTestCase):

    def setUp(self):
        service._cache.clear()
        service._inflight.clear()
        service._provider_cooldown_until = 0.0

    def tearDown(self):
        service._cache.clear()
        service._inflight.clear()
        service._provider_cooldown_until = 0.0

    def test_malformed_wave_forecast_is_rejected(self):
        forecasts = (
            None,
            {},
            [None],
            ["invalid"],
            [{"wave_height": float("nan")}],
        )

        for forecast in forecasts:
            with self.subTest(forecast=forecast):
                self.assertFalse(
                    service._has_usable_wave_data(forecast)
                )

    def test_zero_wave_height_is_valid(self):
        self.assertTrue(
            service._has_usable_wave_data(
                [{"wave_height": 0.0}]
            )
        )

    def test_valid_location_returns_coordinates(self):
        result = service.validate_location(15.299, 74.124)

        self.assertEqual(result["latitude"], 15.299)
        self.assertEqual(result["longitude"], 74.124)
        self.assertTrue(result["valid"])

    def test_invalid_location_is_rejected(self):
        result = service.validate_location(95, 200)

        self.assertFalse(result["valid"])

    async def test_http_429_sets_provider_cooldown(self):
        url = service.MARINE_URL
        request = httpx.Request("GET", url)
        response = httpx.Response(
            429,
            headers={"Retry-After": "30"},
            request=request,
        )

        client = MagicMock()
        client.get = AsyncMock(return_value=response)

        with patch.object(service.time, "time", return_value=100.0):
            with self.assertRaises(service.ProviderRateLimitError):
                await service.fetch_json(client, url, {})

        self.assertEqual(service._provider_cooldown_until, 130.0)

    async def test_dwd_model_selected_when_usable(self):
        context = MagicMock()
        client = MagicMock()
        context.__aenter__ = AsyncMock(return_value=client)
        context.__aexit__ = AsyncMock(return_value=None)

        with patch.object(
            service.httpx,
            "AsyncClient",
            return_value=context,
        ), patch.object(
            service,
            "fetch_json",
            new_callable=AsyncMock,
            side_effect=[
                marine_response(0.8),
                weather_response(),
                sst_response(),
            ],
        ) as fetch:

            result = await service._fetch_marine_forecast(
                15.299, 74.124
            )

        self.assertEqual(result["provider_model"], "dwd_gwam")
        self.assertEqual(result["forecast"][0]["wave_height"], 0.8)
        self.assertEqual(result["forecast"][0]["sea_surface_temperature"], 28.6)
        self.assertEqual(fetch.await_count, 3)

        first_params = fetch.await_args_list[0].args[2]
        self.assertEqual(first_params["models"], "dwd_gwam")

    async def test_best_match_fallback_when_dwd_has_no_data(self):
        context = MagicMock()
        client = MagicMock()
        context.__aenter__ = AsyncMock(return_value=client)
        context.__aexit__ = AsyncMock(return_value=None)

        with patch.object(
            service.httpx,
            "AsyncClient",
            return_value=context,
        ), patch.object(
            service,
            "fetch_json",
            new_callable=AsyncMock,
            side_effect=[
                marine_response(None),
                marine_response(1.2),
                weather_response(),
                sst_response(),
            ],
        ) as fetch:

            result = await service._fetch_marine_forecast(
                15.299, 74.124
            )

        self.assertEqual(result["provider_model"], "best_match")
        self.assertEqual(result["forecast"][0]["wave_height"], 1.2)
        self.assertEqual(result["forecast"][0]["sea_surface_temperature"], 28.6)
        self.assertEqual(fetch.await_count, 4)

        second_params = fetch.await_args_list[1].args[2]
        self.assertEqual(second_params["models"], "best_match")

    async def test_both_models_unavailable_raises_error(self):
        context = MagicMock()
        client = MagicMock()
        context.__aenter__ = AsyncMock(return_value=client)
        context.__aexit__ = AsyncMock(return_value=None)

        with patch.object(
            service.httpx,
            "AsyncClient",
            return_value=context,
        ), patch.object(
            service,
            "fetch_json",
            new_callable=AsyncMock,
            side_effect=[
                marine_response(None),
                marine_response(None),
            ],
        ) as fetch:

            with self.assertRaises(
                service.MarineWaveDataUnavailableError
            ):
                await service._fetch_marine_forecast(
                    15.299, 74.124
                )

        self.assertEqual(fetch.await_count, 2)

    async def test_429_does_not_try_fallback_model(self):
        context = MagicMock()
        client = MagicMock()
        context.__aenter__ = AsyncMock(return_value=client)
        context.__aexit__ = AsyncMock(return_value=None)

        with patch.object(
            service.httpx,
            "AsyncClient",
            return_value=context,
        ), patch.object(
            service,
            "fetch_json",
            new_callable=AsyncMock,
            side_effect=service.ProviderRateLimitError("HTTP 429"),
        ) as fetch:

            with self.assertRaises(service.ProviderRateLimitError):
                await service._fetch_marine_forecast(
                    15.299, 74.124
                )

        self.assertEqual(fetch.await_count, 1)

    async def test_stale_valid_cache_is_used_on_provider_failure(self):
        key = "15.299,74.124"
        cached_result = {
            "forecast": [{"wave_height": 1.2}],
            "cached": False,
        }

        service._cache[key] = (
            time.time() - service.CACHE_SECONDS - 60,
            cached_result,
        )

        with patch.object(
            service,
            "_fetch_marine_forecast",
            new_callable=AsyncMock,
            side_effect=RuntimeError("Provider unavailable"),
        ):
            result = await service.get_marine_forecast(
                15.299, 74.124
            )

        self.assertTrue(result["stale"])
        self.assertTrue(result["cached"])
        self.assertEqual(result["provider_status"], "stale_cache")

    async def test_invalid_fresh_cache_is_rejected_and_refetched(self):
        key = "15.299,74.124"

        service._cache[key] = (
            time.time(),
            {"forecast": [{"wave_height": None}]},
        )

        context = MagicMock()
        client = MagicMock()
        context.__aenter__ = AsyncMock(return_value=client)
        context.__aexit__ = AsyncMock(return_value=None)

        with patch.object(
            service.httpx,
            "AsyncClient",
            return_value=context,
        ), patch.object(
            service,
            "fetch_json",
            new_callable=AsyncMock,
            side_effect=[
                marine_response(1.5),
                weather_response(),
                sst_response(),
            ],
        ):
            result = await service._fetch_marine_forecast(
                15.299, 74.124
            )

        self.assertFalse(result["cached"])
        self.assertEqual(result["provider_model"], "dwd_gwam")
        self.assertEqual(result["forecast"][0]["wave_height"], 1.5)
    async def test_primary_sst_skips_extra_request(self):
        context = MagicMock()
        client = MagicMock()
        context.__aenter__ = AsyncMock(return_value=client)
        context.__aexit__ = AsyncMock(return_value=None)

        with patch.object(
            service.httpx,
            "AsyncClient",
            return_value=context,
        ), patch.object(
            service,
            "fetch_json",
            new_callable=AsyncMock,
            side_effect=[
                marine_response(0.8, 27.4),
                weather_response(),
            ],
        ) as fetch:

            result = await service._fetch_marine_forecast(
                15.299, 74.124
            )

        self.assertEqual(fetch.await_count, 2)
        self.assertEqual(
            result["forecast"][0]["sea_surface_temperature"],
            27.4,
        )
    async def test_partial_primary_sst_uses_fallback_for_missing_values(self):
        marine = {
            "latitude": 15.25,
            "longitude": 73.75,
            "timezone": "Asia/Kolkata",
            "hourly_units": {},
            "hourly": {
                "time": [
                    "2026-12-15T20:00",
                    "2026-12-15T21:00",
                ],
                "wave_height": [0.8, 1.0],
                "wave_period": [8.5, 8.0],
                "sea_surface_temperature": [27.4, None],
            },
        }

        sst = {
            "hourly": {
                "time": [
                    "2026-12-15T20:00",
                    "2026-12-15T21:00",
                ],
                "sea_surface_temperature": [28.0, 27.8],
            },
        }

        context = MagicMock()
        client = MagicMock()
        context.__aenter__ = AsyncMock(return_value=client)
        context.__aexit__ = AsyncMock(return_value=None)

        with patch.object(
            service.httpx,
            "AsyncClient",
            return_value=context,
        ), patch.object(
            service,
            "fetch_json",
            new_callable=AsyncMock,
            side_effect=[
                marine,
                weather_response(),
                sst,
            ],
        ) as fetch:

            result = await service._fetch_marine_forecast(
                15.299, 74.124
            )

        self.assertEqual(fetch.await_count, 3)
        self.assertEqual(
            result["forecast"][0]["sea_surface_temperature"],
            27.4,
        )
        self.assertEqual(
            result["forecast"][1]["sea_surface_temperature"],
            27.8,
        )
    async def test_sst_fallback_failure_preserves_wave_forecast(self):
        context = MagicMock()
        client = MagicMock()
        context.__aenter__ = AsyncMock(return_value=client)
        context.__aexit__ = AsyncMock(return_value=None)

        with patch.object(
            service.httpx,
            "AsyncClient",
            return_value=context,
        ), patch.object(
            service,
            "fetch_json",
            new_callable=AsyncMock,
            side_effect=[
                marine_response(0.8),
                weather_response(),
                service.ProviderRateLimitError("HTTP 429"),
            ],
        ) as fetch:

            result = await service._fetch_marine_forecast(
                15.299, 74.124
            )

        self.assertEqual(fetch.await_count, 3)
        self.assertEqual(result["forecast"][0]["wave_height"], 0.8)
        self.assertIsNone(
            result["forecast"][0].get("sea_surface_temperature")
        )
    async def test_sst_fallback_aligns_values_by_timestamp(self):
        marine = {
            "latitude": 15.25,
            "longitude": 73.75,
            "timezone": "Asia/Kolkata",
            "hourly_units": {},
            "hourly": {
                "time": [
                    "2026-12-15T20:00",
                    "2026-12-15T21:00",
                ],
                "wave_height": [0.8, 1.0],
                "wave_period": [8.5, 8.0],
                "sea_surface_temperature": [None, None],
            },
        }

        sst = {
            "hourly": {
                "time": [
                    "2026-12-15T21:00",
                    "2026-12-15T20:00",
                ],
                "sea_surface_temperature": [27.5, 28.6],
            },
        }

        context = MagicMock()
        client = MagicMock()
        context.__aenter__ = AsyncMock(return_value=client)
        context.__aexit__ = AsyncMock(return_value=None)

        with patch.object(
            service.httpx,
            "AsyncClient",
            return_value=context,
        ), patch.object(
            service,
            "fetch_json",
            new_callable=AsyncMock,
            side_effect=[
                marine,
                weather_response(),
                sst,
            ],
        ) as fetch:

            result = await service._fetch_marine_forecast(
                15.299, 74.124
            )

        self.assertEqual(fetch.await_count, 3)
        self.assertEqual(
            result["forecast"][0]["sea_surface_temperature"],
            28.6,
        )
        self.assertEqual(
            result["forecast"][1]["sea_surface_temperature"],
            27.5,
        )


if __name__ == "__main__":
    unittest.main()