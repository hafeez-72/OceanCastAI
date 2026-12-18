"use client";

import { useCallback, useEffect, useState } from "react";
import { API_BASE } from "@/lib/api";
import { useDeferredVisibility } from "@/lib/useDeferredVisibility";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

interface TimelinePoint {
  input_time?: string;
  prediction_time?: string;
  forecast_horizon_hours?: number;
  ml_wave_height?: number;
  input_wave_height?: number | null;
  input_wind_speed?: number | null;
}

interface PredictionResponse {
  status: string;
  location: {
    latitude: number;
    longitude: number;
  };
  prediction: {
    prediction: {
      wave_height_3h: number;
      forecast_horizon_hours: number;
      unit: string;
    };
    timeline?: TimelinePoint[];
    timeline_method?: string;
    model: {
      name: string;
      metrics: Record<string, unknown> | unknown[];
    };
    input: Record<string, unknown>;
    timestamp: string | null;
    disclaimer: string;
  };
}

interface PredictionPanelProps {
  latitude: number;
  longitude: number;
}


function formatMetricName(name: string) {
  return name
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatValue(value: unknown): string {
  if (typeof value === "number") return value.toFixed(4);
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value === null || value === undefined) return "N/A";

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function formatTime(value?: string) {
  if (!value) return "N/A";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatChartTime(value?: string) {
  if (!value) return "N/A";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function PredictionPanel({
  latitude,
  longitude,
}: PredictionPanelProps) {
  const [data, setData] = useState<PredictionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const { ref: panelRef, isVisible } =
  useDeferredVisibility<HTMLElement>();

  const fetchPrediction = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const url =
        `${API_BASE}/api/marine/predict` +
        `?latitude=${latitude}&longitude=${longitude}`;

      const response = await fetch(url, {
        cache: "no-store",
      });

      if (!response.ok) {
        const errorBody = await response.json().catch(() => null);

        const message =
          errorBody?.detail || `API request failed (${response.status})`;

        throw new Error(message);
      }

      const result: PredictionResponse = await response.json();

      if (
        typeof result?.prediction?.prediction?.wave_height_3h !== "number"
      ) {
        throw new Error("Prediction data format received is invalid.");
      }

      setData(result);
    } catch (err) {
      setData(null);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load wave prediction."
      );
    } finally {
      setLoading(false);
    }
  }, [latitude, longitude]);

 useEffect(() => {
  if (!isVisible) return;
  fetchPrediction();
}, [fetchPrediction, refreshKey, isVisible]);

  const currentWave = data?.prediction.input.wave_height;

  const predictedWave =
    data?.prediction.prediction.wave_height_3h ?? null;

  const numericCurrent =
    typeof currentWave === "number"
      ? currentWave
      : Number(currentWave);

  const hasCurrentWave = Number.isFinite(numericCurrent);

  const difference =
    predictedWave !== null && hasCurrentWave
      ? predictedWave - numericCurrent
      : null;

  const trend =
    difference === null
      ? "Unavailable"
      : difference > 0.05
        ? "Increasing"
        : difference < -0.05
          ? "Decreasing"
          : "Stable";

  const timeline = data?.prediction.timeline ?? [];

  const metrics = data?.prediction.model.metrics;

  const metricEntries: [string, unknown][] = Array.isArray(metrics)
    ? metrics.map((item, index) => [`Metric ${index + 1}`, item])
    : metrics && typeof metrics === "object"
      ? Object.entries(metrics)
      : [];

  // Rolling timeline chart data
  const timelineChartData = timeline
    .filter((item) => typeof item.ml_wave_height === "number")
    .map((item) => ({
      time: formatChartTime(
        item.prediction_time || item.input_time
      ),
      fullTime: item.prediction_time || item.input_time || "",
      mlWave: item.ml_wave_height,
      forecastWave:
        typeof item.input_wave_height === "number"
          ? item.input_wave_height
          : null,
      wind: item.input_wind_speed ?? null,
    }));

  // Fallback chart when the backend timeline is unavailable
  const fallbackChartData =
    predictedWave !== null
      ? [
          {
            time: "Current",
            fullTime: "",
            mlWave: hasCurrentWave ? numericCurrent : undefined,
            forecastWave: null,
            wind: null,
          },
          {
            time: "+3 Hours",
            fullTime: "",
            mlWave: predictedWave,
            forecastWave: null,
            wind: null,
          },
        ]
      : [];

  const chartData =
    timelineChartData.length > 0
      ? timelineChartData
      : fallbackChartData;

  const trendColor =
    trend === "Increasing"
      ? "text-orange-300"
      : trend === "Decreasing"
        ? "text-emerald-300"
        : "text-cyan-200";

  return (
    <>
   <section
  ref={panelRef}
  id="ai-prediction"
  className="intelligence-section w-full space-y-5 rounded-2xl border border-cyan-900/40 bg-[#071522] p-4 text-white md:p-6"
>
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
            OceanCast AI / Machine Learning
          </p>

          <h2 className="mt-2 text-xl font-bold md:text-2xl">
            Wave Prediction Engine
          </h2>

          <p className="mt-1 text-sm text-slate-400">
            Experimental ML wave-height prediction and rolling forecast analysis
          </p>
        </div>

        <button
          onClick={() => setRefreshKey((prev) => prev + 1)}
          disabled={loading}
          className="rounded-lg border border-cyan-700/50 bg-cyan-950/40 px-4 py-2 text-sm font-medium text-cyan-300 transition hover:bg-cyan-900/50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Updating..." : "↻ Refresh"}
        </button>
      </div>

      {/* LOCATION */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
        <p className="text-xs text-slate-400">
          Prediction Location
        </p>

        <p className="mt-1 font-mono text-sm text-cyan-200">
          {latitude.toFixed(4)}° , {longitude.toFixed(4)}°
        </p>
      </div>

      {/* LOADING */}
      {loading && (
        <div className="flex min-h-[200px] items-center justify-center">
          <div className="text-center">
            <div className="mx-auto mb-3 h-9 w-9 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" />

            <p className="text-sm text-slate-400">
              Running machine-learning prediction...
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Fetching marine forecast and processing model
            </p>
          </div>
        </div>
      )}

      {/* ERROR */}
      {!loading && error && (
        <div className="rounded-xl border border-red-800/50 bg-red-950/30 p-4">
          <p className="font-semibold text-red-300">
            Prediction Unavailable
          </p>

          <p className="mt-2 break-words text-sm text-red-200/80">
            {error}
          </p>

          <p className="mt-2 text-xs text-slate-400">
            Check the backend server, marine API connection and trained model.
          </p>

          <button
            onClick={() => setRefreshKey((prev) => prev + 1)}
            className="mt-3 rounded-lg border border-red-800/60 px-3 py-2 text-xs text-red-200 hover:bg-red-950/50"
          >
            Try Again
          </button>
        </div>
      )}

      {/* RESULTS */}
      {!loading && !error && data && predictedWave !== null && (
        <>
          {/* MAIN PREDICTION CARDS */}
<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
  <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
    <p className="break-words text-xs leading-5 text-slate-400">
      Current Input Wave
    </p>

    <p className="mt-2 break-words text-2xl font-bold">
      {hasCurrentWave
        ? numericCurrent.toFixed(2)
        : "N/A"}

      <span className="ml-1 text-base font-normal text-slate-400">
        m
      </span>
    </p>
  </div>

  <div className="min-w-0 rounded-xl border border-cyan-800/40 bg-cyan-950/30 p-4">
    <p className="break-words text-xs leading-5 text-cyan-300">
      Provider Forecast / +3 Hours
    </p>

    <p className="mt-2 break-words text-2xl font-bold text-cyan-200">
      {predictedWave.toFixed(2)}

      <span className="ml-1 text-base font-normal">
        m
      </span>
    </p>
  </div>

  <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
    <p className="break-words text-xs leading-5 text-slate-400">
      Predicted Change
    </p>

    <p
      className={`mt-2 break-words text-2xl font-bold ${
        difference === null
          ? "text-white"
          : difference > 0
            ? "text-orange-300"
            : difference < 0
              ? "text-emerald-300"
              : "text-white"
      }`}
    >
      {difference === null
        ? "N/A"
        : `${difference > 0 ? "+" : ""}${difference.toFixed(2)} m`}
    </p>
  </div>
</div>

          {/* TREND / MODEL */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <p className="text-sm text-slate-400">
                Wave Trend
              </p>

              <p className={`mt-2 text-lg font-semibold ${trendColor}`}>
                {trend === "Increasing" && "\u2197 "}
                {trend === "Decreasing" && "\u2198 "}
                {trend === "Stable" && "\u2192 "}
                {trend}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                Based on current conditions and the 3-hour forecast
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <p className="text-sm text-slate-400">
                Forecast Source
              </p>

              <p className="mt-2 break-words text-lg font-semibold text-cyan-200">
                {data.prediction.model.name}
              </p>
            </div>
          </div>

          {/* 3-HOUR CHART */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <h3 className="mb-4 font-semibold">
              {timelineChartData.length > 0 ? "Rolling ML Prediction Timeline" : "Current vs 3-Hour Provider Forecast"}
            </h3>

            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#243647"
                  />

                  <XAxis
                    dataKey="time"
                    stroke="#94a3b8"
                  />

                  <YAxis
                    stroke="#94a3b8"
                    unit=" m"
                    domain={["auto", "auto"]}
                  />

                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0b1b2a",
                      border: "1px solid #164e63",
                      borderRadius: "10px",
                      color: "#ffffff",
                    }}
                    formatter={(value) => [
                      `${Number(value).toFixed(3)} m`,
                      "Wave Height",
                    ]}
                  />

                  <Line
                    type="monotone"
                    dataKey="mlWave"
                    name="Wave Height"
                    stroke="#22d3ee"
                    strokeWidth={3}
                    dot={{ r: 5 }}
                    activeDot={{ r: 7 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </section>

    {!loading && !error && data && predictedWave !== null && (
      <section
        id="prediction-details"
        className="intelligence-section w-full space-y-5 rounded-2xl border border-cyan-900/40 bg-[#071522] p-4 text-white md:p-6"
      >
        <>

          {/* ROLLING TIMELINE */}
          <div className="rounded-xl border border-cyan-900/40 bg-slate-900/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-cyan-200">
                  Rolling ML Prediction Timeline
                </h3>

                <p className="mt-1 text-xs text-slate-400">
                  Model estimates generated from successive marine forecast inputs
                </p>
              </div>

              <span className="rounded-full border border-cyan-800/50 bg-cyan-950/40 px-3 py-1 text-xs text-cyan-300">
                {timeline.length} data points
              </span>
            </div>

            {timeline.length > 0 ? (
              <>
                {/* TIMELINE CHART */}
                <div className="mt-5 h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={chartData}
                      margin={{
                        top: 10,
                        right: 10,
                        left: 0,
                        bottom: 5,
                      }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#243647"
                      />

                      <XAxis
                        dataKey="time"
                        stroke="#94a3b8"
                        tick={{ fontSize: 11 }}
                      />

                      <YAxis
                        stroke="#94a3b8"
                        unit=" m"
                        domain={["auto", "auto"]}
                        tick={{ fontSize: 11 }}
                      />

                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0b1b2a",
                          border: "1px solid #164e63",
                          borderRadius: "10px",
                          color: "#ffffff",
                        }}
                        labelFormatter={(_, payload) => {
                          const item = payload?.[0]?.payload;

                          return item?.fullTime
                            ? formatTime(item.fullTime)
                            : "";
                        }}
                        formatter={(value, name) => {
                          if (value === null || value === undefined) {
                            return ["N/A", String(name)];
                          }

                          return [
                            `${Number(value).toFixed(3)} m`,
                            String(name),
                          ];
                        }}
                      />

                      <Legend />

                      <Line
                        type="monotone"
                        dataKey="mlWave"
                        name="ML Estimated Wave"
                        stroke="#22d3ee"
                        strokeWidth={3}
                        dot={{ r: 3 }}
                        activeDot={{ r: 6 }}
                        connectNulls={false}
                      />

                      <Line
                        type="monotone"
                        dataKey="forecastWave"
                        name="Forecast Input Wave"
                        stroke="#f59e0b"
                        strokeWidth={2}
                        strokeDasharray="5 5"
                        dot={{ r: 2 }}
                        connectNulls={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {/* TIMELINE DATA TABLE */}
                <div className="mt-4 overflow-x-auto rounded-xl border border-slate-800">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="bg-[#071522] text-xs uppercase text-slate-400">
                      <tr>
                        <th className="px-3 py-3">Forecast Time</th>
                        <th className="px-3 py-3">ML Estimate</th>
                        <th className="px-3 py-3">Forecast Input</th>
                        <th className="px-3 py-3">Wind Input</th>
                      </tr>
                    </thead>

                    <tbody>
                      {timeline.map((item, index) => (
                        <tr
                          key={`${item.prediction_time || item.input_time || "point"}-${index}`}
                          className="border-t border-slate-800 hover:bg-slate-800/30"
                        >
                          <td className="px-3 py-3 text-slate-300">
                            {formatTime(
                              item.prediction_time || item.input_time
                            )}
                          </td>

                          <td className="px-3 py-3 font-semibold text-cyan-300">
                            {typeof item.ml_wave_height === "number"
                              ? `${item.ml_wave_height.toFixed(3)} m`
                              : "N/A"}
                          </td>

                          <td className="px-3 py-3 text-amber-300">
                            {typeof item.input_wave_height === "number"
                              ? `${item.input_wave_height.toFixed(3)} m`
                              : "N/A"}
                          </td>

                          <td className="px-3 py-3 text-slate-300">
                            {typeof item.input_wind_speed === "number"
                              ? `${item.input_wind_speed.toFixed(2)} m/s`
                              : "N/A"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* TIMELINE EXPLANATION */}
                <div className="mt-4 rounded-lg border border-amber-800/40 bg-amber-950/20 p-3">
                  <p className="text-xs leading-5 text-amber-200/80">
                    <strong className="text-amber-300">
                      Timeline methodology:
                    </strong>{" "}
                    Each point applies the existing ML model to a successive
                    forecast input. This is a rolling model estimate—not a
                    separately trained 6-hour, 12-hour or 24-hour prediction
                    model.
                  </p>
                </div>
              </>
            ) : (
              <div className="mt-4 rounded-lg border border-slate-800 bg-[#071522] p-4">
                <p className="text-sm text-slate-400">
                  Rolling timeline data is not present in the current API
                  response. The primary 3-hour prediction is still available.
                </p>
              </div>
            )}
          </div>

          {/* MODEL METRICS */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <h3 className="mb-3 font-semibold">
              Model Performance
            </h3>

            {metricEntries.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {metricEntries.map(([name, value]) => (
                  <div
                    key={name}
                    className="rounded-lg border border-slate-800 bg-[#071522] p-3"
                  >
                    <p className="text-xs text-slate-400">
                      {formatMetricName(name)}
                    </p>

                    <p className="mt-1 break-words text-lg font-semibold text-white">
                      {formatValue(value)}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-400">
                Model metrics are not available in the API response.
              </p>
            )}
          </div>

          {/* MODEL INPUT FEATURES */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <h3 className="mb-3 font-semibold">
              Prediction Input Features
            </h3>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {Object.entries(data.prediction.input).map(
                ([key, value]) => (
                  <div
                    key={key}
                    className="rounded-lg border border-slate-800 bg-[#071522] p-3"
                  >
                    <p className="text-xs text-slate-400">
                      {formatMetricName(key)}
                    </p>

                    <p className="mt-1 break-words text-sm font-medium">
                      {formatValue(value)}
                    </p>
                  </div>
                )
              )}
            </div>
          </div>

          {/* TIMESTAMP */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-xs text-slate-400">
            <p>
              Prediction reference time:{" "}
              {data.prediction.timestamp
                ? formatTime(data.prediction.timestamp)
                : "Not provided"}
            </p>

            <p className="mt-1">
              Primary forecast horizon:{" "}
              {data.prediction.prediction.forecast_horizon_hours} hours
            </p>

            <p className="mt-1">
              Timeline method:{" "}
              {data.prediction.timeline_method ||
                "Rolling forecast-input estimation"}
            </p>
          </div>

          {/* DISCLAIMER */}
          <div className="rounded-xl border border-amber-800/40 bg-amber-950/20 p-4">
            <p className="text-sm font-semibold text-amber-300">
              Experimental Prediction
            </p>

            <p className="mt-2 text-xs leading-5 text-amber-100/70">
              {data.prediction.disclaimer}
            </p>

            <p className="mt-2 text-xs leading-5 text-slate-400">
              OceanCast AI is a student research project. It is not an
              official marine forecast, navigational system, or
              safety-warning service. Predictions may be inaccurate.
            </p>
          </div>
        </>
      </section>
    )}
    </>
  );
}