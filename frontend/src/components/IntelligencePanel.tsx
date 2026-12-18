"use client";

import { useEffect, useState } from "react";
import { API_BASE } from "@/lib/api";
import { useDeferredVisibility } from "@/lib/useDeferredVisibility";
type Props = {
  latitude: number;
  longitude: number;
};

type IntelligenceResponse = {
  status?: string;
  location?: {
    latitude?: number;
    longitude?: number;
  };
  intelligence?: {
    status?: string;
    engine?: string;
    analysis?: Record<string, any>;
    insights?: string[];
    report?: string;
    disclaimer?: string;
  };
};


export default function IntelligencePanel({
  latitude,
  longitude,
}: Props) {
  const [data, setData] = useState<IntelligenceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { ref: panelRef, isVisible } =
  useDeferredVisibility<HTMLElement>();

  async function loadIntelligence() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API_BASE}/api/marine/intelligence?latitude=${latitude}&longitude=${longitude}`,
        { cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }

      const result = await response.json();
      setData(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load intelligence."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
  if (!isVisible) return;
  loadIntelligence();
}, [latitude, longitude, isVisible]);

  const intelligence = data?.intelligence;
  const analysis = intelligence?.analysis || {};

  function formatLabel(key: string) {
    return key
      .replace(/_/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  function formatValue(value: any): string {
    if (value === null || value === undefined) return "N/A";

    if (typeof value === "number") {
      return Number.isFinite(value) ? value.toFixed(2) : "N/A";
    }

    if (typeof value === "boolean") {
      return value ? "Yes" : "No";
    }

    if (typeof value === "object") {
      return JSON.stringify(value);
    }

    return String(value);
  }

  return (
   <section
  ref={panelRef}
  className="rounded-2xl border border-cyan-500/20 bg-slate-950 p-5 text-white shadow-lg shadow-cyan-950/20"
>
      {/* Header */}
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
            OceanCast AI
          </div>

          <h2 className="mt-1 text-xl font-bold">
            Marine Intelligence
          </h2>

          <p className="mt-1 text-xs text-slate-400">
            Automated ocean condition analysis
          </p>
        </div>

        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-300">
          AI ENGINE
        </div>
      </div>

      {/* Location */}
      <div className="mb-4 rounded-xl bg-slate-900 p-3">
        <p className="text-xs text-slate-400">Analyzed coordinates</p>

        <p className="mt-1 font-mono text-sm text-cyan-300">
          {latitude.toFixed(4)}°, {longitude.toFixed(4)}°
        </p>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center gap-3 rounded-xl bg-slate-900 p-5">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />

          <p className="text-sm text-slate-300">
            Analyzing marine conditions...
          </p>
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4">
          <p className="text-sm font-semibold text-red-400">
            Intelligence connection failed
          </p>

          <p className="mt-1 text-xs text-slate-300">
            {error}
          </p>

          <button
            onClick={loadIntelligence}
            className="mt-3 rounded-lg bg-red-500/20 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/30"
          >
            Retry Analysis
          </button>
        </div>
      )}

      {/* Results */}
      {!loading && !error && intelligence && (
        <>
          {/* Analysis metrics */}
          <div className="grid grid-cols-2 gap-3">
            {Object.entries(analysis).map(([key, value]) => (
              <div
                key={key}
                className="rounded-xl border border-slate-800 bg-slate-900 p-3"
              >
                <p className="text-xs text-slate-400">
                  {formatLabel(key)}
                </p>

                <p className="mt-2 break-words text-sm font-semibold text-white">
                  {formatValue(value)}
                </p>
              </div>
            ))}
          </div>

          {/* Insights */}
          {intelligence.insights &&
            intelligence.insights.length > 0 && (
              <div className="mt-5">
                <h3 className="mb-3 text-sm font-semibold text-cyan-300">
                  AI-Generated Insights
                </h3>

                <div className="space-y-2">
                  {intelligence.insights.map((insight, index) => (
                    <div
                      key={index}
                      className="flex gap-3 rounded-xl border border-slate-800 bg-slate-900 p-3"
                    >
                      <span className="mt-0.5 text-cyan-400">◆</span>

                      <p className="text-sm leading-6 text-slate-300">
                        {insight}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

          {/* Report */}
          {intelligence.report && (
            <div className="mt-5 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
              <h3 className="mb-2 text-sm font-semibold text-cyan-300">
                Marine Analysis Report
              </h3>

              <p className="whitespace-pre-line text-sm leading-6 text-slate-300">
                {intelligence.report}
              </p>
            </div>
          )}

          {/* Disclaimer */}
          {intelligence.disclaimer && (
            <p className="mt-4 border-t border-slate-800 pt-3 text-xs leading-5 text-slate-500">
              {intelligence.disclaimer}
            </p>
          )}
        </>
      )}

      {/* Refresh */}
      {!loading && !error && (
        <button
          onClick={loadIntelligence}
          className="mt-5 w-full rounded-xl border border-cyan-500/30 bg-cyan-500/10 py-3 text-sm font-semibold text-cyan-300 transition hover:bg-cyan-500/20"
        >
          Refresh Intelligence
        </button>
      )}
    </section>
  );
}

