"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, RefreshCw, Waves } from "lucide-react";
import { API_BASE } from "@/lib/api";
import ForecastUncertaintyPanel, {
  type ForecastUncertaintyData,
} from "./ForecastUncertaintyPanel";

type Evaluation = {
  mae?: number;
  rmse?: number;
  r2?: number;
  train_samples?: number;
  test_samples?: number;
  feature_count?: number;
};

type Prediction = {
  horizon_hours: number;
  predicted_wave_height_m: number;
  model_type?: string;
  evaluation?: {
    ml?: Evaluation;
    persistence_baseline?: Evaluation;
  };
};

type ShapFeature = {
  feature: string;
  label?: string;
  value?: number;
  shap_value: number;
  impact?: string;
};

type HorizonExplanation = {
  horizon_hours: number;
  base_value_m: number;
  model_output_m: number;
  top_features: ShapFeature[];
  explanation_method?: string;
};

type LiveResponse = {
  status: string;
  prediction_type?: string;
  location?: {
    requested_latitude?: number;
    requested_longitude?: number;
    marine_grid_latitude?: number;
    marine_grid_longitude?: number;
  };
  current_timestamp?: string;
  history?: {
    preceding_hourly_values?: number;
    first_timestamp?: string;
    last_preceding_timestamp?: string;
    source?: string;
    actual_buoy_observations?: boolean;
  };
  current_conditions?: Record<string, number | string | null>;
  prediction?: {
    status?: string;
    prediction_type?: string;
    unit?: string;
    predictions?: Prediction[];
    model?: {
      name?: string;
      horizons?: number[];
      training_dataset?: string;
    };
  };
  uncertainty?: ForecastUncertaintyData;
  explainability?: {
    status?: string;
    method?: string;
    interpretation?: string;
    explanations?: HorizonExplanation[];
  };
  source?: {
    name?: string;
    type?: string;
    url?: string;
  };
  limitations?: string[];
};

function numberText(value?: number | null, digits = 2) {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toFixed(digits)
    : "â€”";
}

function formatTime(value?: string) {
  if (!value) return "â€”";
  return value.replace("T", " ");
}

export default function LiveMLPredictionPanel({
  latitude,
  longitude,
}: {
  latitude: number;
  longitude: number;
}) {
  const [data, setData] = useState<LiveResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeHorizon, setActiveHorizon] = useState(3);

  const fetchLivePrediction = useCallback(async () => {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      setError("Enter valid latitude and longitude coordinates.");
      setData(null);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const url =
        `${API_BASE}/api/marine/ml/live-predict` +
        `?latitude=${encodeURIComponent(latitude)}` +
        `&longitude=${encodeURIComponent(longitude)}`;

      const response = await fetch(url, { cache: "no-store" });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.detail || result?.message || "Live ML prediction request failed."
        );
      }

      if (
        result?.status !== "success" ||
        !Array.isArray(result?.prediction?.predictions) ||
        !Array.isArray(result?.explainability?.explanations)
      ) {
        throw new Error("The live ML API returned an unexpected response.");
      }

      setData(result as LiveResponse);
    } catch (err) {
      setData(null);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to retrieve live ML predictions."
      );
    } finally {
      setLoading(false);
    }
  }, [latitude, longitude]);

  useEffect(() => {
    void fetchLivePrediction();
  }, [fetchLivePrediction]);

  const predictions = data?.prediction?.predictions ?? [];
  const explanations = data?.explainability?.explanations ?? [];
  const selectedExplanation =
    explanations.find((item) => item.horizon_hours === activeHorizon) ??
    explanations[0];

  const selectedPrediction = predictions.find(
    (item) => item.horizon_hours === selectedExplanation?.horizon_hours
  );

  const features = selectedExplanation?.top_features ?? [];
  const maxContribution = Math.max(
    0.000001,
    ...features.map((item) => Math.abs(item.shap_value))
  );

  const conditions = data?.current_conditions ?? {};
  const metricRows = predictions.map((item) => ({
    horizon: item.horizon_hours,
    ml: item.evaluation?.ml,
    baseline: item.evaluation?.persistence_baseline,
  }));

  return (
    <section className="panel mt-5">
      <div className="panel-header">
        <div>
          <div className="panel-kicker">LIVE INPUT · MULTI-HORIZON MODEL</div>
          <h2>OceanCast Live ML Prediction</h2>
          <p className="welcome-description">
            Experimental machine-learning estimates generated from recent
            hourly marine model inputs for the selected coordinates.
          </p>
        </div>

        <div className="tag">3H · 6H · 12H · 24H</div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
        <div className="flex items-center gap-2 text-sm text-amber-300">
          <AlertTriangle size={17} />
          <strong>Experimental ML â€” not an official marine forecast</strong>
        </div>

        <button
          onClick={() => void fetchLivePrediction()}
          disabled={loading}
          className="primary-button flex items-center gap-2"
        >
          <RefreshCw size={15} className={loading ? "spin" : ""} />
          {loading ? "Updating..." : "Refresh live ML"}
        </button>
      </div>

      {loading && !data && (
        <div className="loading-message">
          Fetching recent marine inputs and generating ML predictions...
        </div>
      )}

      {error && (
        <div className="error-message mb-4">
          <AlertTriangle size={16} className="mr-2 inline" />
          {error}
        </div>
      )}

      {data && (
        <>
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-3">
              <div className="text-xs text-slate-400">Input history</div>
              <div className="mt-1 text-xl font-semibold text-slate-100">
                {data.history?.preceding_hourly_values ?? "â€”"} hours
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Preceding hourly values
              </div>
            </div>

            <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-3">
              <div className="text-xs text-slate-400">Current wave height</div>
              <div className="mt-1 text-xl font-semibold text-cyan-300">
                {numberText(
                  typeof conditions.wave_height === "number"
                    ? conditions.wave_height
                    : null
                )}{" "}
                m
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Current marine model input
              </div>
            </div>

            <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-3">
              <div className="text-xs text-slate-400">Input timestamp</div>
              <div className="mt-1 text-sm font-semibold text-slate-100">
                {formatTime(data.current_timestamp)}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Requested: {numberText(data.location?.requested_latitude, 4)},
                {" "}{numberText(data.location?.requested_longitude, 4)}
              </div>
            </div>
          </div>

          <div className="mb-5">
            <div className="mb-3 flex items-center gap-2">
              <Waves size={18} className="text-cyan-400" />
              <h3 className="font-semibold text-slate-100">
                Predicted wave heights
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {predictions.map((item) => (
                <button
                  key={item.horizon_hours}
                  type="button"
                  onClick={() => setActiveHorizon(item.horizon_hours)}
                  className={`rounded-xl border p-4 text-left transition ${
                    activeHorizon === item.horizon_hours
                      ? "border-cyan-400 bg-cyan-500/10"
                      : "border-slate-700 bg-slate-900/50 hover:border-slate-500"
                  }`}
                >
                  <div className="text-xs text-slate-400">
                    +{item.horizon_hours} hours
                  </div>
                  <div className="mt-2 text-2xl font-bold text-cyan-300">
                    {numberText(item.predicted_wave_height_m)} m
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    Predicted wave height
                  </div>
                </button>
              ))}
            </div>
          </div>

          <ForecastUncertaintyPanel
            data={data.uncertainty}
            activeHorizon={activeHorizon}
          />

          <div className="mb-5 rounded-xl border border-slate-700 bg-slate-900/40 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="panel-kicker">MODEL INTERPRETABILITY</div>
                <h3 className="font-semibold text-slate-100">
                  SHAP feature contributions
                </h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {explanations.map((item) => (
                  <button
                    key={item.horizon_hours}
                    onClick={() => setActiveHorizon(item.horizon_hours)}
                    className={`rounded-lg border px-3 py-1.5 text-xs ${
                      activeHorizon === item.horizon_hours
                        ? "border-cyan-400 bg-cyan-500/15 text-cyan-300"
                        : "border-slate-700 text-slate-400"
                    }`}
                  >
                    {item.horizon_hours}h
                  </button>
                ))}
              </div>
            </div>

            {selectedExplanation && (
              <>
                <div className="mb-3 grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-slate-800/70 p-3">
                    <div className="text-xs text-slate-400">SHAP base value</div>
                    <div className="mt-1 font-semibold text-slate-100">
                      {numberText(selectedExplanation.base_value_m)} m
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-800/70 p-3">
                    <div className="text-xs text-slate-400">Model output</div>
                    <div className="mt-1 font-semibold text-cyan-300">
                      {numberText(selectedExplanation.model_output_m)} m
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  {features.map((feature) => {
                    const positive = feature.shap_value >= 0;
                    const width =
                      (Math.abs(feature.shap_value) / maxContribution) * 100;

                    return (
                      <div key={feature.feature}>
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-slate-200">
                            {feature.label || feature.feature}
                          </span>
                          <span
                            className={
                              positive ? "text-emerald-400" : "text-rose-400"
                            }
                          >
                            {positive ? "+" : ""}
                            {numberText(feature.shap_value, 4)} m
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full ${
                              positive ? "bg-emerald-400" : "bg-rose-400"
                            }`}
                            style={{ width: `${width}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <p className="mt-3 text-xs text-slate-400">
                  Positive SHAP values push the model output higher relative
                  to its baseline; negative values push it lower. These are
                  model contributions, not proof of physical causation.
                </p>
              </>
            )}
          </div>

          <div className="mb-5">
            <div className="mb-3 flex items-center gap-2">
              <Activity size={18} className="text-cyan-400" />
              <h3 className="font-semibold text-slate-100">
                Model evaluation vs persistence baseline
              </h3>
            </div>

            <p className="mb-3 text-xs text-slate-400">
              Historical test-set metrics, not live prediction confidence.
              Lower MAE/RMSE and higher RÂ² are generally better.
            </p>

            <div className="overflow-x-auto rounded-xl border border-slate-700">
              <table className="w-full min-w-[540px] text-left text-sm">
                <thead className="bg-slate-800/80 text-xs text-slate-400">
                  <tr>
                    <th className="p-3">Horizon</th>
                    <th className="p-3">Model MAE</th>
                    <th className="p-3">Baseline MAE</th>
                    <th className="p-3">Model RMSE</th>
                    <th className="p-3">Baseline RMSE</th>
                    <th className="p-3">Model RÂ²</th>
                  </tr>
                </thead>
                <tbody>
                  {metricRows.map((row) => (
                    <tr
                      key={row.horizon}
                      className="border-t border-slate-800 text-slate-200"
                    >
                      <td className="p-3">{row.horizon}h</td>
                      <td className="p-3">{numberText(row.ml?.mae, 4)}</td>
                      <td className="p-3">
                        {numberText(row.baseline?.mae, 4)}
                      </td>
                      <td className="p-3">{numberText(row.ml?.rmse, 4)}</td>
                      <td className="p-3">
                        {numberText(row.baseline?.rmse, 4)}
                      </td>
                      <td className="p-3">{numberText(row.ml?.r2, 4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-3">
              <div className="text-xs text-slate-400">Data source</div>
              <div className="mt-1 text-sm font-semibold text-slate-100">
                {data.source?.name || "Open-Meteo Marine API"}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {data.history?.source || "Marine model data"}
              </div>
            </div>

            <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-3">
              <div className="text-xs text-slate-400">Model</div>
              <div className="mt-1 text-sm font-semibold text-slate-100">
                {data.prediction?.model?.name || "OceanCast multi-horizon model"}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {data.prediction?.model?.training_dataset || "Training dataset details unavailable"}
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
            <div className="mb-2 text-sm font-semibold text-amber-300">
              Data and safety limitations
            </div>
            <ul className="list-disc space-y-1 pl-5 text-xs text-slate-300">
              <li>
                Recent input history uses marine model data, not direct buoy
                observations.
              </li>
              <li>
                Actual buoy observations available:{" "}
                {data.history?.actual_buoy_observations ? "Yes" : "No"}.
              </li>
              <li>
                This experimental model is not an official forecast or warning.
                Follow official marine forecasts and local authorities for
                safety decisions.
              </li>
              {(data.limitations ?? []).map((item, index) => (
                <li key={`${index}-${item}`}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="mt-3 text-xs text-slate-500">
            History: {formatTime(data.history?.first_timestamp)} to{" "}
            {formatTime(data.history?.last_preceding_timestamp)}
            {selectedPrediction
              ? ` · Selected horizon: ${selectedPrediction.horizon_hours} hours`
              : ""}
          </div>
        </>
      )}
    </section>
  );
}
