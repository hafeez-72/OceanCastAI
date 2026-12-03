"use client";
import OceanMap from "@/components/OceanMap";
import IntelligencePanel from "@/components/IntelligencePanel";
import StormRiskPanel from "@/components/StormRiskPanel";
import HistoricalMLReplayPanel from "@/components/HistoricalMLReplayPanel";
import PredictionPanel from "@/components/PredictionPanel";
import LiveMLPredictionPanel from "@/components/LiveMLPredictionPanel";
import MarineAssistant from "@/components/MarineAssistant";
import MarineSafetyPanel from "@/components/MarineSafetyPanel";
import MarineVision from "@/components/MarineVision";
import { useEffect, useState } from "react";
import { API_BASE } from "@/lib/api";
import {
  Activity,
  Anchor,
  Bot,
  Cloud,
  Compass,
  Database,
  Gauge,
  History,
  MapPin,
  Menu,
  X,
  RefreshCw,
  ShieldAlert,
  Waves,
  Wind,
} from "lucide-react";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

type ForecastRow = {
  time: string;
  wave_height?: number | null;
  wave_period?: number | null;
  wave_direction?: number | null;
  swell_wave_height?: number | null;
  swell_wave_period?: number | null;
  sea_surface_temperature?: number | null;
  ocean_current_velocity?: number | null;
  ocean_current_direction?: number | null;
  temperature_2m?: number | null;
  relative_humidity_2m?: number | null;
  precipitation?: number | null;
  pressure_msl?: number | null;
  wind_speed_10m?: number | null;
  wind_direction_10m?: number | null;
  wind_gusts_10m?: number | null;
};

type ForecastResponse = {
  location: {
    requested_latitude: number;
    requested_longitude: number;
    marine_grid_latitude?: number;
    marine_grid_longitude?: number;
  };
  timezone: string;
  units: Record<string, string>;
  forecast: ForecastRow[];
  sources: { name: string; type: string; url: string }[];
  generated_at: string;
  cached: boolean;
};

const presets = [
  { name: "Goa Coast", lat: 15.0, lon: 72.0 },
  { name: "Mumbai Offshore", lat: 19.0, lon: 72.5 },
  { name: "Arabian Sea", lat: 15.0, lon: 65.0 },
  { name: "Lakshadweep", lat: 10.0, lon: 72.0 },
  { name: "Bay of Bengal", lat: 15.0, lon: 88.0 },
  { name: "Chennai Offshore", lat: 13.0, lon: 80.5 },
  { name: "Andaman Sea", lat: 12.0, lon: 93.0 },
];

const navigation = [
  { name: "Overview", icon: Gauge },
  { name: "Marine Weather", icon: Cloud },
  { name: "Wave Forecast", icon: Waves },
  { name: "AI Prediction", icon: Activity },
  { name: "Historical Replay", icon: History },
  { name: "Ocean Map", icon: Compass },
  { name: "Marine Assistant", icon: Bot },
  { name: "Marine Vision", icon: Anchor },
  { name: "Safety & Health", icon: ShieldAlert },
];

function valueOrDash(value: number | null | undefined, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }

  return value.toFixed(digits);
}

function formatTime(value: string) {
  return value.slice(11, 16);
}

function formatDate(value: string) {
  return value.replace("T", " ");
}

export default function Home() {
  const [data, setData] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("Overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [selected, setSelected] = useState("Goa Coast");
  const [latitude, setLatitude] = useState("15.0");
  const [longitude, setLongitude] = useState("72.0");

  async function loadForecast(lat = latitude, lon = longitude) {
    setLoading(true);
    setError("");

    try {
      const url =
        `${API_BASE}/api/marine/forecast` +
        `?latitude=${encodeURIComponent(lat)}` +
        `&longitude=${encodeURIComponent(lon)}`;

      const response = await fetch(url, {
        cache: "no-store",
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(errorBody || "Forecast API request failed");
      }

      const result: ForecastResponse = await response.json();
      setData(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load marine forecast"
      );
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  function choosePreset(name: string) {
    const preset = presets.find((p) => p.name === name);

    if (!preset) return;

    setSelected(name);
    setLatitude(String(preset.lat));
    setLongitude(String(preset.lon));
    loadForecast(String(preset.lat), String(preset.lon));
  }

  function submitCoordinates(e: React.FormEvent) {
    e.preventDefault();

    const lat = Number(latitude);
    const lon = Number(longitude);

    if (
      latitude.trim() === "" ||
      longitude.trim() === "" ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      setError("Enter valid coordinates between latitude -90 to 90 and longitude -180 to 180.");
      return;
    }

    setSelected("Custom location");
    loadForecast(String(lat), String(lon));
  }
function handleMapLocationSelect(
  lat: number,
  lon: number,
  region: string
) {
  const nextLat = String(lat);
  const nextLon = String(lon);

  setSelected(region);
  setLatitude(nextLat);
  setLongitude(nextLon);

  loadForecast(nextLat, nextLon);
}

  useEffect(() => {
    loadForecast("15.0", "72.0");
  }, []);

  const current = data?.forecast?.[0];

  const chartData = (data?.forecast ?? []).map((row) => ({
    time: formatTime(row.time),
    wave: row.wave_height,
    wind: row.wind_speed_10m,
    period: row.wave_period,
  }));

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Waves size={25} />
          </div>
          <div>
            <div className="brand-name">OCEANCAST<span> AI</span></div>
            <div className="brand-caption">MARINE INTELLIGENCE</div>
          </div>
        </div>

        <div className="nav-label">WORKSPACE</div>

        <nav className="navigation">
          {navigation.map((item, index) => {
            const Icon = item.icon;

            return (
              <button
                key={item.name}
                className={`nav-item ${activeTab === item.name ? "active" : ""}`}
                
                onClick={() => {
  setActiveTab(item.name);

 const sectionMap: Record<string, string> = {
  "Overview": "overview",
  "Marine Weather": "marine-weather",
  "Wave Forecast": "wave-forecast",
  "AI Prediction": "ai-prediction",
  "Historical Replay": "historical-replay",
  "Ocean Map": "ocean-map",
  "Marine Assistant": "marine-assistant",
  "Safety & Health": "marine-safety",
"Marine Vision": "marine-vision",
};

  const targetId = sectionMap[item.name];

  if (targetId) {
    document.getElementById(targetId)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }
}}
              >
                <Icon size={18} />
                <span>{item.name}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="system-card">
            <div className="system-card-top">
              <span className={`system-dot ${data ? "online" : "offline"}`} />
              SYSTEM STATUS
            </div>
            <div className="system-title">
              {data ? "Marine data connected" : loading ? "Connecting..." : "Data unavailable"}
            </div>
            <div className="system-subtitle">
              {data ? "Forecast API responding" : "Check API connection"}
            </div>
          </div>

          <div className="sidebar-footer">
            <span>OCEANCAST AI</span>
            <span>v1.0.0</span>
          </div>
        </div>
      </aside>

      {mobileNavOpen && (
        <>
          <button
            className="mobile-nav-overlay"
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="mobile-nav-drawer">
            <div className="mobile-nav-header">
              <div className="brand">
                <div className="brand-icon">
                  <Waves size={25} />
                </div>
                <div>
                  <div className="brand-name">OCEANCAST<span> AI</span></div>
                  <div className="brand-caption">MARINE INTELLIGENCE</div>
                </div>
              </div>
              <button
                className="icon-button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
              >
                <X size={19} />
              </button>
            </div>

            <div className="nav-label">WORKSPACE</div>
            <nav className="navigation">
              {navigation.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.name}
                    className={`nav-item ${activeTab === item.name ? "active" : ""}`}
                    
                    onClick={() => {
                      setActiveTab(item.name);
                      setMobileNavOpen(false);

                      const sectionMap: Record<string, string> = {
                        "Overview": "overview",
                        "Marine Weather": "marine-weather",
                        "Wave Forecast": "wave-forecast",
                        "AI Prediction": "ai-prediction",
                        "Historical Replay": "historical-replay",
                        "Ocean Map": "ocean-map",
                        "Marine Assistant": "marine-assistant",
                        "Safety & Health": "marine-safety",
                        "Marine Vision": "marine-vision",
                      };

                      const targetId = sectionMap[item.name];
                      if (targetId) {
                        document.getElementById(targetId)?.scrollIntoView({
                          behavior: "smooth",
                          block: "start",
                        });
                      }
                    }}
                  >
                    <Icon size={18} />
                    <span>{item.name}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </>
      )}

      <section className="main-content">
        <header className="topbar">
          <button
            className="mobile-menu icon-button"
            onClick={() => setMobileNavOpen((open) => !open)}
            aria-label={mobileNavOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileNavOpen}
          >
            {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <button
            className="mobile-menu-floating icon-button"
            onClick={() => setMobileNavOpen((open) => !open)}
            aria-label={mobileNavOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileNavOpen}
          >
            {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="breadcrumb">
            Workspace <span>/</span> <strong>Marine Overview</strong>
          </div>

          <div className="topbar-right">
            <div className="connection-pill">
              <span className={`status-dot ${data ? "online" : "offline"}`} />
              {data ? "Forecast connected" : loading ? "Loading" : "Unavailable"}
            </div>

            <button
              className="icon-button"
              onClick={() => loadForecast()}
              title="Refresh forecast"
              disabled={loading}
            >
              <RefreshCw size={17} className={loading ? "spin" : ""} />
            </button>
          </div>
        </header>

        <div id="overview" className="dashboard">
          <section className="welcome-section">
            <div>
              <div className="eyebrow">
                <span className="eyebrow-dot" />
                REAL MARINE FORECAST DATA
              </div>

              <h1>Ocean intelligence,<br /><span>made actionable.</span></h1>

              <p className="welcome-description">
                Explore marine wave conditions, weather variables and
                forecast patterns using external forecast data.
              </p>
            </div>
          </section>

          <section className="panel location-selector">
            <div className="panel-header">
              <div>
                <div className="panel-kicker">LOCATION SELECTION</div>
                <h2>Marine forecast location</h2>
              </div>
              <MapPin className="panel-icon" size={19} />
            </div>

            <div className="preset-buttons">
              {presets.map((preset) => (
                <button
                  key={preset.name}
                  className={`preset-button ${
                    selected === preset.name ? "selected" : ""
                  }`}
                  onClick={() => choosePreset(preset.name)}
                >
                  {preset.name}
                </button>
              ))}
            </div>

            <form className="coordinate-form" onSubmit={submitCoordinates}>
              <div className="coordinate-input">
                <label>Latitude</label>
                <input
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  inputMode="decimal"
                />
              </div>

              <div className="coordinate-input">
                <label>Longitude</label>
                <input
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  inputMode="decimal"
                />
              </div>

              <button className="primary-button" type="submit" disabled={loading}>
                <MapPin size={15} />
                Fetch location
              </button>
            </form>

            {error && <div className="error-message">{error}</div>}

            {loading && (
              <div className="loading-message">
                Fetching marine and weather forecast...
              </div>
            )}
          </section>

          <section className="status-banner">
            <div className="status-banner-icon">
              <Database size={21} />
            </div>
            <div className="status-banner-content">
              <strong>
                {data ? "Forecast data successfully retrieved" : "Marine forecast integration"}
              </strong>
              <p>
                {data
                  ? "External model forecast data is displayed. These values are not direct ocean sensor observations."
                  : "Connect to the backend to retrieve forecast data."}
              </p>
            </div>
            <div className="banner-status">
              <span className={`status-dot ${data ? "online" : "offline"}`} />
              {data ? "FORECAST READY" : "WAITING"}
            </div>
          </section>
          <section className="intelligence-section">
  <IntelligencePanel
    latitude={Number(latitude)}
    longitude={Number(longitude)}
  />
</section>
<section className="intelligence-section">
  <StormRiskPanel
    latitude={Number(latitude)}
    longitude={Number(longitude)}
  />
</section>
<section
  id="ai-prediction"
  className="intelligence-section"
>
  <div className="panel-header">
    <div>
      <div className="panel-kicker">MACHINE LEARNING ENGINE</div>
      <h2>AI Wave Prediction</h2>
    </div>
    <div className="tag">3-HOUR PREDICTION</div>
  </div>

  <PredictionPanel
    latitude={Number(latitude)}
    longitude={Number(longitude)}
  />
</section>
<section
  id="historical-replay"
  className="intelligence-section"
>
  <div className="panel-header">
    <div>
      <div className="panel-kicker">HISTORICAL MACHINE LEARNING ANALYSIS</div>
      <h2>Historical Wave Prediction Replay</h2>
      <p className="welcome-description">
        Compare model predictions with historical wave observations
        across multiple marine regions.
      </p>
    </div>
    <div className="tag">EXPERIMENTAL ML</div>
  </div>

  <LiveMLPredictionPanel
    latitude={Number(latitude)}
    longitude={Number(longitude)}
  />

  <HistoricalMLReplayPanel />
</section>

          <section id="marine-weather" className="metrics-grid">
            <MetricCard
              icon={<Waves size={19} />}
              title="Wave height"
              value={valueOrDash(current?.wave_height)}
              unit="m"
              detail="Significant wave forecast"
              color="cyan"
            />
            <MetricCard
              icon={<Wind size={19} />}
              title="Wind speed"
              value={valueOrDash(current?.wind_speed_10m)}
              unit="km/h"
              detail="10 metre wind forecast"
              color="blue"
            />
            <MetricCard
              icon={<Cloud size={19} />}
              title="Sea temperature"
              value={valueOrDash(current?.sea_surface_temperature)}
              unit="°C"
              detail="Sea surface forecast"
              color="violet"
            />
            <MetricCard
              icon={<Activity size={19} />}
              title="Wave period"
              value={valueOrDash(current?.wave_period)}
              unit="s"
              detail="Mean wave period"
              color="green"
            />
          </section>

          <section className="metrics-grid secondary-metrics">
            <MetricCard
              icon={<Wind size={19} />}
              title="Wind gust"
              value={valueOrDash(current?.wind_gusts_10m)}
              unit="km/h"
              detail="Forecast gust"
              color="blue"
            />
            <MetricCard
              icon={<Compass size={19} />}
              title="Wave direction"
              value={valueOrDash(current?.wave_direction, 0)}
              unit="°"
              detail="Direction waves come from"
              color="cyan"
            />
            <MetricCard
              icon={<Gauge size={19} />}
              title="Pressure"
              value={valueOrDash(current?.pressure_msl)}
              unit="hPa"
              detail="Mean sea-level pressure"
              color="violet"
            />
            <MetricCard
              icon={<Cloud size={19} />}
              title="Air temperature"
              value={valueOrDash(current?.temperature_2m)}
              unit="°C"
              detail="2 metre temperature"
              color="green"
            />
          </section>

          <section id="wave-forecast" className="content-grid">
            <div className="panel forecast-panel">
              <div className="panel-header">
                <div>
                  <div className="panel-kicker">EXTERNAL MODEL FORECAST</div>
                  <h2>Hourly wave height</h2>
                </div>
                <div className="tag">24 HOURS</div>
              </div>

              <div className="chart-container">
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <LineChart data={chartData}>
                      <CartesianGrid stroke="#203247" strokeDasharray="4 4" />
                      <XAxis
                        dataKey="time"
                        stroke="#8296ac"
                        tick={{ fontSize: 10 }}
                        interval={3}
                      />
                      <YAxis
                        stroke="#8296ac"
                        tick={{ fontSize: 10 }}
                        unit=" m"
                      />
                      <Tooltip
                        contentStyle={{
                          background: "#102033",
                          border: "1px solid #294156",
                          borderRadius: "8px",
                          color: "#e5eef7",
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="wave"
                        name="Wave height (m)"
                        stroke="#35d5e8"
                        strokeWidth={2.5}
                        dot={false}
                        connectNulls={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="chart-placeholder">
                    <Activity size={27} />
                    <strong>Waiting for forecast data</strong>
                  </div>
                )}
              </div>

              <div className="forecast-footer">
                <div className="forecast-source">
                  <span className="source-dot" />
                  Provider: Open-Meteo
                </div>
                <span className="muted-text">Model forecast</span>
              </div>
            </div>

            <div className="panel location-panel">
              <div className="panel-header">
                <div>
                  <div className="panel-kicker">SELECTED LOCATION</div>
                  <h2>{selected}</h2>
                </div>
                <MapPin size={18} className="panel-icon" />
              </div>

              <div className="map-placeholder">
                <div className="map-rings">
                  <div className="map-ring ring-one" />
                  <div className="map-ring ring-two" />
                  <div className="map-ring ring-three" />
                  <div className="map-center">
                    <Anchor size={23} />
                  </div>
                </div>
                <span className="map-label">
                  {latitude}, {longitude}
                </span>
                <span className="map-sub-label">
                  Explore marine conditions on the interactive map below
                </span>
              </div>

              <div className="location-details">
                <div className="location-row">
                  <span>Requested coordinates</span>
                  <strong>{latitude}, {longitude}</strong>
                </div>
                <div className="location-row">
                  <span>Forecast timezone</span>
                  <strong>{data?.timezone ?? "—"}</strong>
                </div>
                <div className="location-row">
                  <span>Cache status</span>
                  <strong>{data ? (data.cached ? "Cached" : "Fresh request") : "—"}</strong>
                </div>
              </div>
            </div>
          </section>

          <section className="panel hourly-panel">
            <div className="panel-header">
              <div>
                <div className="panel-kicker">FORECAST DETAILS</div>
                <h2>Hourly marine conditions</h2>
              </div>
              <div className="tag">24 HOURS</div>
            </div>

            <div className="table-wrapper">
              <table className="forecast-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Wave (m)</th>
                    <th>Period (s)</th>
                    <th>Direction (°)</th>
                    <th>Wind (km/h)</th>
                    <th>Gust (km/h)</th>
                    <th>Swell (m)</th>
                    <th>Air (°C)</th>
                    <th>Sea (°C)</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.forecast ?? []).map((row) => (
                    <tr key={row.time}>
                      <td>{formatTime(row.time)}</td>
                      <td>{valueOrDash(row.wave_height)}</td>
                      <td>{valueOrDash(row.wave_period)}</td>
                      <td>{valueOrDash(row.wave_direction, 0)}</td>
                      <td>{valueOrDash(row.wind_speed_10m)}</td>
                      <td>{valueOrDash(row.wind_gusts_10m)}</td>
                      <td>{valueOrDash(row.swell_wave_height)}</td>
                      <td>{valueOrDash(row.temperature_2m)}</td>
                      <td>{valueOrDash(row.sea_surface_temperature)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section id="marine-assistant" className="assistant-dashboard-section">
  <MarineAssistant
    latitude={Number(latitude)}
    longitude={Number(longitude)}
  />
</section>
<section id="marine-vision" className="intelligence-section">
            <div className="panel-header">
              <div>
                <div className="panel-kicker">COMPUTER VISION ANALYTICS</div>
                <h2>Marine Vision</h2>
                <p className="welcome-description">
                  Browser-based image analysis for visual image characteristics.
                </p>
              </div>
              <div className="tag">IMAGE PROCESSING</div>
            </div>

            <MarineVision />
          </section>

          <section id="marine-safety">
            <MarineSafetyPanel
              location={selected}
              waveHeight={current?.wave_height}
              windSpeed={current?.wind_speed_10m}
              windGust={current?.wind_gusts_10m}
              airTemperature={current?.temperature_2m}
              seaTemperature={current?.sea_surface_temperature}
              precipitation={current?.precipitation}
            />
          </section>
          <section className="panel source-panel">
            <div className="panel-kicker">DATA TRANSPARENCY</div>
            <h2>Forecast source and timestamps</h2>

            <div className="source-details">
              <div>
                <span>Data type</span>
                <strong>External model forecast</strong>
              </div>
              <div>
                <span>Marine provider</span>
                <strong>Open-Meteo Marine API</strong>
              </div>
              <div>
                <span>Weather provider</span>
                <strong>Open-Meteo Weather API</strong>
              </div>
              <div>
                <span>Generated at</span>
                <strong>{data?.generated_at ?? "—"}</strong>
              </div>
              <div>
                <span>Forecast timezone</span>
                <strong>{data?.timezone ?? "—"}</strong>
              </div>
            </div>

            <p className="disclaimer">
              Marine forecast values are model outputs and may differ from actual
              conditions. This development application is not a navigation or
              safety authority. Follow official marine warnings and qualified
              guidance.
            </p>

            <div className="attribution">
              Weather data by Open-Meteo. Marine model sources include
              Copernicus, ECMWF, NOAA/NCEP and DWD, depending on location and
              model availability.
            </div>
          </section>

         <section id="ocean-map" className="intelligence-section">
            <OceanMap
              latitude={latitude}
              longitude={longitude}
              selectedRegion={selected}
              onLocationSelect={handleMapLocationSelect}
            />
          </section>

          <footer className="dashboard-footer">
            <span>OCEANCAST AI · Marine Intelligence</span>
            <span>External forecast data · Not direct sensor observations</span>
          </footer>
        </div>
      </section>
    </main>
  );
}

function MetricCard({
  icon,
  title,
  value,
  unit,
  detail,
  color,
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
  unit: string;
  detail: string;
  color: string;
}) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <div className={`metric-icon ${color}`}>{icon}</div>
        <span className="metric-live">FORECAST</span>
      </div>
      <div className="metric-title">{title}</div>
      <div className="metric-value">
        {value}
        <span>{unit}</span>
      </div>
      <div className="metric-detail">{detail}</div>
    </div>
  );
}
















