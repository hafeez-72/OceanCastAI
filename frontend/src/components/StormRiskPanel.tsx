"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, ShieldCheck, Waves } from "lucide-react";
import { API_BASE } from "@/lib/api";
import { useDeferredVisibility } from "@/lib/useDeferredVisibility";
type RiskFactor = {
  name: string;
  value: number | null;
  unit: string;
  score: number | null;
  maximum_score: number;
  available: boolean;
};

type StormAssessment = {
  status?: string;
  engine?: string;
  assessment_window_hours?: number;
  method?: string;
  risk_score?: number;
  risk_level?: string;
  data_coverage?: {
    available_factors?: number;
    total_factors?: number;
  };
  peak_conditions?: Record<string, number | string | null>;
  factors?: RiskFactor[];
  risk_drivers?: string[];
  disclaimer?: string;
  sources?: { name?: string; type?: string; url?: string }[];
  generated_at?: string;
};

type StormRiskResponse = {
  status?: string;
  location?: {
    latitude?: number;
    longitude?: number;
  };
  assessment?: StormAssessment;
};

type Props = {
  latitude: number;
  longitude: number;
};

function levelClass(level?: string) {
  switch ((level || "").toLowerCase()) {
    case "high":
      return "storm-level-high";
    case "elevated":
      return "storm-level-elevated";
    case "moderate":
      return "storm-level-moderate";
    default:
      return "storm-level-low";
  }
}

function displayValue(value: number | string | null | undefined) {
  if (value === null || value === undefined) return "N/A";
  if (typeof value === "number") return Number.isFinite(value) ? value.toFixed(2) : "N/A";
  return value;
}

export default function StormRiskPanel({ latitude, longitude }: Props) {
  const [assessment, setAssessment] = useState<StormAssessment | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { ref: panelRef, isVisible } =
  useDeferredVisibility<HTMLElement>();

  const loadAssessment = useCallback(async () => {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      setError("Please select valid map coordinates.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API_BASE}/api/marine/storm-risk?latitude=${latitude}&longitude=${longitude}`,
        { cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error(`Storm-risk API error: ${response.status}`);
      }

      const result: StormRiskResponse = await response.json();

      if (!result.assessment) {
        throw new Error("Storm-risk assessment was not included in the API response.");
      }

      setAssessment(result.assessment);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load storm-risk assessment."
      );
    } finally {
      setLoading(false);
    }
  }, [latitude, longitude]);

 useEffect(() => {
  if (!isVisible) return;
  loadAssessment();
}, [loadAssessment, isVisible]);

  const coverage = assessment?.data_coverage;
  const factors = assessment?.factors || [];
  const peak = assessment?.peak_conditions || {};

  return (
    <section ref={panelRef} className="storm-risk-panel">
      <div className="storm-risk-header">
        <div>
          <div className="panel-kicker">EXPERIMENTAL MARINE ANALYTICS</div>
          <h2 className="storm-risk-title">
            <AlertTriangle size={21} />
            Storm-Risk Assessment
          </h2>
          <p className="storm-risk-subtitle">
            Forecast-based 24-hour environmental risk indicator
          </p>
        </div>

        <button
          type="button"
          className="storm-refresh-button"
          onClick={loadAssessment}
          disabled={loading}
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          {loading ? "Updating..." : "Refresh"}
        </button>
      </div>

      {error && <div className="storm-error">{error}</div>}

      {loading && !assessment && (
        <div className="storm-loading">Loading experimental risk assessment...</div>
      )}

      {assessment && (
        <>
          <div className="storm-summary-grid">
            <div className="storm-score-card">
              <span className="storm-card-label">EXPERIMENTAL RISK SCORE</span>
              <strong className="storm-score">
                {displayValue(assessment.risk_score)}
              </strong>
              <span className="storm-score-caption">
                Project-defined weighted score
              </span>
            </div>

            <div className={`storm-level-card ${levelClass(assessment.risk_level)}`}>
              <span className="storm-card-label">ASSESSMENT LEVEL</span>
              <strong>{assessment.risk_level || "Unavailable"}</strong>
              <span className="storm-score-caption">
                {assessment.assessment_window_hours || 24}-hour forecast window
              </span>
            </div>

            <div className="storm-coverage-card">
              <span className="storm-card-label">DATA COVERAGE</span>
              <strong>
                {coverage?.available_factors ?? 0}/{coverage?.total_factors ?? 0}
              </strong>
              <span className="storm-score-caption">Available forecast factors</span>
            </div>
          </div>

          <div className="storm-section">
            <h3><Waves size={17} /> Peak forecast conditions</h3>
            <div className="storm-peak-grid">
              {Object.entries(peak).map(([key, value]) => (
                <div className="storm-peak-item" key={key}>
                  <span>{key.replace(/_/g, " ")}</span>
                  <strong>{displayValue(value)}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="storm-section">
            <h3>Risk factor breakdown</h3>
            <div className="storm-factor-list">
              {factors.map((factor) => {
                const percentage =
                  factor.available && factor.score !== null && factor.maximum_score > 0
                    ? Math.max(0, Math.min(100, (factor.score / factor.maximum_score) * 100))
                    : 0;

                return (
                  <div className="storm-factor" key={factor.name}>
                    <div className="storm-factor-heading">
                      <span>{factor.name}</span>
                      <strong>
                        {factor.available
                          ? `${factor.score ?? 0} / ${factor.maximum_score}`
                          : "Unavailable"}
                      </strong>
                    </div>
                    <div className="storm-factor-track">
                      <div
                        className="storm-factor-fill"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <div className="storm-factor-value">
                      Forecast value: {displayValue(factor.value)} {factor.unit}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="storm-section">
            <h3><ShieldCheck size={17} /> Main risk drivers</h3>
            {assessment.risk_drivers?.length ? (
              <ul className="storm-driver-list">
                {assessment.risk_drivers.map((driver) => (
                  <li key={driver}>{driver}</li>
                ))}
              </ul>
            ) : (
              <p className="storm-muted">No significant drivers identified by this indicator.</p>
            )}
          </div>

          <div className="storm-disclaimer">
            <strong>Scientific limitation</strong>
            <p>
              {assessment.disclaimer ||
                "This is an experimental project-defined indicator based on forecast-model data. It is not a calibrated storm probability, cyclone prediction, official warning, or navigation/safety decision rating. Always follow official weather alerts."}
            </p>
          </div>

          <div className="storm-footer">
            <div className="storm-sources">
              <strong>Data sources:</strong>
              {(assessment.sources || []).map((source) => (
                <div key={source.name}>
                  {source.url ? (
                    <a href={source.url} target="_blank" rel="noopener noreferrer">
                      {source.name || "Forecast API"}
                    </a>
                  ) : (
                    <span>{source.name || "Forecast API"}</span>
                  )}
                  <small>{source.type || "Forecast data"}</small>
                </div>
              ))}
            </div>
            <span>
              {assessment.generated_at
                ? `Generated: ${new Date(assessment.generated_at).toLocaleString()}`
                : ""}
            </span>
          </div>
        </>
      )}
    </section>
  );
}


