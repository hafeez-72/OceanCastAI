"use client";

import { useCallback, useEffect, useState } from "react";
import { API_BASE } from "@/lib/api";
import {
  Activity,
  AlertTriangle,
  Clock,
  Database,
  RefreshCw,
  Waves,
} from "lucide-react";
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


const regions = [
  { id: "goa_coast", label: "Goa Coast" },
  { id: "arabian_sea", label: "Arabian Sea" },
  { id: "andaman_sea", label: "Andaman Sea" },
  { id: "bay_of_bengal", label: "Bay of Bengal" },
  { id: "lakshadweep", label: "Lakshadweep" },
];

interface ReplayPrediction {
  horizon_hours: number;
  predicted_wave_height_m: number;
  model_type: string;
  evaluation?: {
    ml?: {
      mae?: number;
      rmse?: number;
      r2?: number;
    };
    persistence_baseline?: {
      mae?: number;
      rmse?: number;
      r2?: number;
    };
    train_samples?: number;
    test_samples?: number;
    feature_count?: number;
    cutoff_time?: string;
  };
}

interface ReplayComparison {
  horizon_hours: number;
  prediction_m: number;
  actual_m: number;
  actual_timestamp: string;
  absolute_error_m: number;
}
interface ShapFeature {
  feature: string;
  label: string;
  value: number;
  shap_value: number;
  impact: "increases" | "decreases" | "neutral";
}

interface HorizonExplanation {
  horizon_hours: number;
  base_value_m: number;
  model_output_m: number;
  top_features: ShapFeature[];
  explanation_method: string;
}

interface ExplainabilityResponse {
  status: string;
  method: string;
  interpretation: string;
  unit: string;
  explanations: HorizonExplanation[];
}
interface ReplayResponse {
  status: string;
  replay_mode: boolean;
  region: string;
  region_dataset: string;
  selected_timestamp: string;
  dataset_latest_timestamp: string;
  dataset_observation_count: number;
  data_age_hours: number;
  data_freshness: string;
  location: {
    latitude: number;
    longitude: number;
  };
  prediction: {
    status: string;
    prediction_type: string;
    unit: string;
    predictions: ReplayPrediction[];
    model: {
      name: string;
      horizons: number[];
      training_dataset: string;
    };
    input_quality: {
      historical_observations_used: number;
      historical_requirement: number;
      history_source: string;
    };
    limitations: string[];
  };
  historical_comparison: ReplayComparison[];
  explainability?: ExplainabilityResponse;
  disclaimer: string;
}

function formatTimestamp(value?: string) {
  if (!value) return "N/A";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatNumber(value?: number, digits = 3) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "N/A";
  }

  return value.toFixed(digits);
}

function getRegionLabel(region: string) {
  return regions.find((item) => item.id === region)?.label ?? region;
}

export default function HistoricalMLReplayPanel() {
  const [region, setRegion] = useState("goa_coast");
  const [data, setData] = useState<ReplayResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchReplay = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const url =
        `${API_BASE}/api/marine/ml/replay` +
        `?region=${encodeURIComponent(region)}`;

      const response = await fetch(url, {
        cache: "no-store",
      });

      if (!response.ok) {
        const body = await response.text();
        throw new Error(
          body || `Historical replay API failed (${response.status})`
        );
      }

      const result: ReplayResponse = await response.json();

      if (
        result.status !== "success" ||
        !Array.isArray(result.historical_comparison) ||
        !Array.isArray(result.prediction?.predictions)
      ) {
        throw new Error("Unexpected historical replay response format.");
      }

      setData(result);
    } catch (err) {
      setData(null);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load historical replay data."
      );
    } finally {
      setLoading(false);
    }
  }, [region]);

  useEffect(() => {
    fetchReplay();
  }, [fetchReplay]);

  const chartData = (data?.historical_comparison ?? []).map((item) => ({
    horizon: `${item.horizon_hours}h`,
    predicted: item.prediction_m,
    actual: item.actual_m,
    error: item.absolute_error_m,
  }));

  const isStale = data?.data_freshness === "stale";

  return (
    <section className="panel intelligence-section">
      <div className="panel-header">
        <div>
          <div className="panel-kicker">HISTORICAL MODEL VALIDATION</div>
          <h2>Historical ML Replay</h2>
          <p className="welcome-description">
            Replay a historical ocean observation and compare model predictions
            against recorded wave heights.
          </p>
        </div>

        <div className="tag">EXPERIMENTAL ML</div>
      </div>

      {/* Important experimental status */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
        <AlertTriangle size={18} className="text-amber-400" />
        <strong className="text-sm text-amber-300">
          Historical Replay / Experimental ML — Not Live Forecast
        </strong>
      </div>

      {/* Region selection and refresh */}
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <label className="mb-1 block text-xs text-slate-400">
            Historical region
          </label>

          <select
            value={region}
            onChange={(event) => setRegion(event.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500"
          >
            {regions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={fetchReplay}
          disabled={loading}
          className="primary-button flex items-center gap-2"
        >
          <RefreshCw size={15} className={loading ? "spin" : ""} />
          {loading ? "Loading replay..." : "Refresh replay"}
        </button>
      </div>

      {/* Loading state */}
      {loading && !data && (
        <div className="loading-message mt-4">
          Loading historical observations and ML predictions...
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="error-message mt-4">
          <AlertTriangle size={16} className="inline mr-2" />
          {error}
        </div>
      )}

      {/* Data */}
      {data && (
        <>
          {/* Dataset status */}
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-3">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Clock size={15} />
                Selected replay time
              </div>
              <div className="mt-2 text-sm font-semibold text-slate-100">
                {formatTimestamp(data.selected_timestamp)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-3">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Database size={15} />
                Dataset observations
              </div>
              <div className="mt-2 text-sm font-semibold text-slate-100">
                {data.dataset_observation_count.toLocaleString()}
              </div>
            </div>

            <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-3">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Activity size={15} />
                Data freshness
              </div>
              <div
                className={`mt-2 text-sm font-semibold ${
                  isStale ? "text-amber-400" : "text-emerald-400"
                }`}
              >
                {data.data_freshness.toUpperCase()} ·{" "}
                {formatNumber(data.data_age_hours, 1)} hours old
              </div>
            </div>
          </div>

          {isStale && (
            <div className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-sm text-amber-300">
              Historical dataset is not current. This replay uses stored
              observations and is not a live ocean forecast.
            </div>
          )}

          {/* Prediction cards */}
          <div className="mt-5">
            <div className="panel-kicker mb-3">MODEL PREDICTIONS</div>

            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {data.prediction.predictions.map((prediction) => {
                const comparison = data.historical_comparison.find(
                  (item) =>
                    item.horizon_hours === prediction.horizon_hours
                );

                return (
                  <div
                    key={prediction.horizon_hours}
                    className="rounded-xl border border-slate-700/70 bg-slate-900/70 p-4"
                  >
                    <div className="text-xs text-slate-400">
                      {prediction.horizon_hours}-hour horizon
                    </div>

                    <div className="mt-2 flex items-baseline gap-1">
                      <span className="text-2xl font-bold text-cyan-300">
                        {formatNumber(prediction.predicted_wave_height_m)}
                      </span>
                      <span className="text-xs text-slate-400">m</span>
                    </div>

                    <div className="mt-3 border-t border-slate-700 pt-3">
                      <div className="text-xs text-slate-400">
                        Actual recorded
                      </div>
                      <div className="mt-1 text-sm font-semibold text-slate-100">
                        {formatNumber(comparison?.actual_m)} m
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="text-xs text-slate-400">
                        Absolute error
                      </div>
                      <div className="mt-1 text-sm font-semibold text-amber-300">
                        {formatNumber(comparison?.absolute_error_m)} m
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Comparison chart */}
          <div className="mt-5 rounded-xl border border-slate-700/70 bg-slate-900/40 p-3 sm:p-4">
            <div className="mb-3">
              <div className="panel-kicker">VALIDATION COMPARISON</div>
              <h3 className="mt-1 text-sm font-semibold text-slate-100">
                Predicted vs Actual Wave Height
              </h3>
            </div>

            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart
                  data={chartData}
                  margin={{ top: 10, right: 10, left: 0, bottom: 5 }}
                >
                  <CartesianGrid
                    stroke="#203247"
                    strokeDasharray="4 4"
                  />
                  <XAxis
                    dataKey="horizon"
                    stroke="#8296ac"
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis
                    stroke="#8296ac"
                    tick={{ fontSize: 11 }}
                    unit=" m"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0b1726",
                      border: "1px solid #31465d",
                      borderRadius: "10px",
                      color: "#e5eef7",
                    }}
                    formatter={(value) => [
                      `${Number(value).toFixed(3)} m`,
                    ]}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="predicted"
                    name="ML predicted"
                    stroke="#22d3ee"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="actual"
                    name="Historical actual"
                    stroke="#34d399"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="loading-message">
                No comparison data available for chart.
              </div>
            )}
          </div>
 {/* Explainable AI - SHAP Analysis */}
          <div className="mt-5 rounded-xl border border-cyan-500/20 bg-slate-900/50 p-4">
            <div className="mb-2">
              <div className="panel-kicker">MODEL INTERPRETABILITY</div>
              <h3 className="mt-1 text-lg font-semibold text-cyan-300">
                Explainable AI — SHAP Analysis
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Understand which input features contributed most to each
                experimental wave-height prediction.
              </p>
            </div>

            {data.explainability?.explanations?.length ? (
              <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
                {data.explainability.explanations.map((explanation) => {
                  const maxImpact = Math.max(
                    ...explanation.top_features.map(
                      (feature) => Math.abs(feature.shap_value)
                    ),
                    0.000001
                  );

                  return (
                    <div
                      key={explanation.horizon_hours}
                      className="rounded-xl border border-slate-700 bg-slate-950/70 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-semibold text-slate-100">
                          {explanation.horizon_hours}-Hour Explanation
                        </h4>
                        <span className="rounded-md bg-cyan-500/10 px-2 py-1 text-xs text-cyan-300">
                          SHAP TreeExplainer
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <div className="rounded-lg bg-slate-900 p-2">
                          <div className="text-xs text-slate-400">
                            Baseline output
                          </div>
                          <div className="mt-1 font-semibold text-slate-200">
                            {formatNumber(explanation.base_value_m)} m
                          </div>
                        </div>

                        <div className="rounded-lg bg-slate-900 p-2">
                          <div className="text-xs text-slate-400">
                            Model output
                          </div>
                          <div className="mt-1 font-semibold text-cyan-300">
                            {formatNumber(explanation.model_output_m)} m
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Top contributing features
                      </div>

                      <div className="mt-3 space-y-4">
                        {explanation.top_features.map((feature) => {
                          const positive = feature.shap_value > 0;
                          const negative = feature.shap_value < 0;

                          const barColor = positive
                            ? "bg-cyan-400"
                            : negative
                              ? "bg-amber-400"
                              : "bg-slate-500";

                          const impactLabel = positive
                            ? "Increases output"
                            : negative
                              ? "Decreases output"
                              : "Neutral impact";

                          const barWidth = Math.max(
                            (Math.abs(feature.shap_value) / maxImpact) * 100,
                            2
                          );

                          return (
                            <div key={feature.feature}>
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-medium text-slate-200">
                                    {feature.label}
                                  </div>
                                  <div className="mt-0.5 text-xs text-slate-500">
                                    Input value: {formatNumber(feature.value, 3)}
                                  </div>
                                </div>

                                <div className="text-right">
                                  <div
                                    className={`text-sm font-semibold ${
                                      positive
                                        ? "text-cyan-300"
                                        : negative
                                          ? "text-amber-300"
                                          : "text-slate-400"
                                    }`}
                                  >
                                    {positive ? "+" : ""}
                                    {formatNumber(feature.shap_value, 4)} m
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {impactLabel}
                                  </div>
                                </div>
                              </div>

                              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
                                <div
                                  className={`h-full rounded-full ${barColor}`}
                                  style={{ width: `${barWidth}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-3 rounded-lg border border-slate-700 bg-slate-950/50 p-3 text-sm text-slate-400">
                SHAP explanations are not available in this API response.
              </div>
            )}

            <div className="mt-4 rounded-lg border border-slate-700/70 bg-slate-950/50 p-3">
              <div className="text-xs font-semibold text-slate-300">
                How to interpret SHAP values
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Positive SHAP contributions increase the model output relative
                to its baseline. Negative contributions decrease it. Bar
                length represents the magnitude of each contribution.
                SHAP values explain model behaviour, not physical causes
                or guaranteed ocean conditions.
              </p>
            </div>
          </div>
          {/* Replay details */}
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-slate-700/70 bg-slate-900/50 p-3">
              <div className="text-xs text-slate-400">Region / Dataset</div>
              <div className="mt-1 text-sm font-semibold text-slate-100">
                {getRegionLabel(data.region)}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {data.region_dataset}
              </div>
            </div>

            <div className="rounded-xl border border-slate-700/70 bg-slate-900/50 p-3">
              <div className="text-xs text-slate-400">Model</div>
              <div className="mt-1 text-sm font-semibold text-slate-100">
                {data.prediction.model.name}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {data.prediction.predictions[0]?.model_type ?? "ML model"}
              </div>
            </div>
          </div>

          {/* Safety disclaimer */}
          <div className="mt-4 rounded-xl border border-red-500/25 bg-red-500/5 p-4">
            <div className="flex items-start gap-2">
              <AlertTriangle
                size={18}
                className="mt-0.5 shrink-0 text-red-400"
              />
              <div>
                <div className="text-sm font-semibold text-red-300">
                  Experimental research feature — not for marine safety decisions
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {data.disclaimer}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  Historical replay evaluates model behavior against stored data.
                  It is not a real-time forecast. Always rely on official marine
                  forecasts and authorized safety advisories for actual decisions.
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}


