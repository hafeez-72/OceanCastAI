"use client";

type HorizonUncertainty = {
  horizon_hours: number;
  tree_count: number;
  tree_prediction_std_m: number;
  tree_spread_p10_m: number;
  tree_spread_p90_m: number;
  historical_rmse_m: number | null;
  historical_mae_m: number | null;
  recent_wave_std_24h_m: number;
};

export type ForecastUncertaintyData = {
  status: string;
  method?: string;
  interpretation?: string;
  calibrated_interval_available?: boolean;
  confidence_probability_available?: boolean;
  horizons: HorizonUncertainty[];
  limitations?: string[];
};

function metric(value?: number | null, digits = 3) {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toFixed(digits)
    : "—";
}

export default function ForecastUncertaintyPanel({
  data,
  activeHorizon,
}: {
  data?: ForecastUncertaintyData;
  activeHorizon: number;
}) {
  const selected = data?.horizons?.find(
    (item) => item.horizon_hours === activeHorizon
  );

  return (
    <section className="mb-5 rounded-xl border border-slate-700 bg-slate-900/40 p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="panel-kicker">EXPERIMENTAL MODEL DIAGNOSTICS</div>
          <h3 className="font-semibold text-slate-100">
            Forecast Uncertainty Analysis
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Ensemble disagreement, historical error and recent input variability
          </p>
        </div>
        <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300">
          Experimental
        </span>
      </div>

      {!data || data.status !== "success" || !selected ? (
        <p className="text-sm text-slate-400">
          Uncertainty diagnostics are unavailable for this horizon.
        </p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-sm font-semibold text-cyan-300">
              {selected.horizon_hours}H horizon
            </span>
            <span className="text-xs text-slate-400">
              {selected.tree_count} ensemble trees
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-700 bg-slate-800/60 p-3">
              <div className="text-xs text-slate-400">
                Tree prediction standard deviation
              </div>
              <div className="mt-2 text-xl font-semibold text-cyan-300">
                {metric(selected.tree_prediction_std_m)} m
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Disagreement among individual trees
              </p>
            </div>

            <div className="rounded-lg border border-slate-700 bg-slate-800/60 p-3">
              <div className="text-xs text-slate-400">
                Historical test-set RMSE
              </div>
              <div className="mt-2 text-xl font-semibold text-slate-100">
                {metric(selected.historical_rmse_m)} m
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Historical root mean squared error
              </p>
            </div>

            <div className="rounded-lg border border-slate-700 bg-slate-800/60 p-3">
              <div className="text-xs text-slate-400">
                Historical test-set MAE
              </div>
              <div className="mt-2 text-xl font-semibold text-slate-100">
                {metric(selected.historical_mae_m)} m
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Historical mean absolute error
              </p>
            </div>

            <div className="rounded-lg border border-slate-700 bg-slate-800/60 p-3">
              <div className="text-xs text-slate-400">
                Recent 24h wave variability
              </div>
              <div className="mt-2 text-xl font-semibold text-slate-100">
                {metric(selected.recent_wave_std_24h_m)} m
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Standard deviation of recent wave heights
              </p>
            </div>
          </div>

          <div className="mt-3 rounded-lg border border-slate-700 bg-slate-800/50 p-3">
            <div className="text-sm font-medium text-slate-200">
              P10–P90 tree-output spread
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-lg font-semibold text-cyan-300">
              <span>{metric(selected.tree_spread_p10_m)} m</span>
              <span className="text-slate-500">—</span>
              <span>{metric(selected.tree_spread_p90_m)} m</span>
            </div>
            <p className="mt-1 text-xs text-amber-300">
              This is the distribution of individual tree outputs, NOT a
              calibrated forecast prediction interval.
            </p>
          </div>

          <div className="mt-3 space-y-2 text-xs text-slate-400">
            <p>
              <strong className="text-slate-200">Tree disagreement:</strong>{" "}
              Measures variation among model trees; lower spread means more
              agreement, not necessarily greater accuracy.
            </p>
            <p>
              <strong className="text-slate-200">Historical error:</strong>{" "}
              MAE and RMSE describe past holdout-test performance, not
              guaranteed live prediction error.
            </p>
            <p>
              <strong className="text-slate-200">Input variability:</strong>{" "}
              Describes changes in the preceding 24-hour wave-height history.
            </p>
          </div>

          <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
            No calibrated prediction interval or confidence probability is
            available. These experimental diagnostics do not guarantee
            prediction accuracy or coverage. Inputs are marine model data,
            not direct buoy observations.
          </div>
        </>
      )}
    </section>
  );
}