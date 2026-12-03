"use client";

import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
  useMapEvents,
} from "react-leaflet";

import "leaflet/dist/leaflet.css";
import { API_BASE } from "@/lib/api";
import type { OceanMapProps } from "./OceanMap";

type HourlyForecast = {
  wave_height?: number | null;
  wave_period?: number | null;
  wind_speed_10m?: number | null;
  sea_surface_temperature?: number | null;
  [key: string]: number | string | null | undefined;
};

type ForecastData = {
  location?: {
    latitude?: number;
    longitude?: number;
  };
  forecast?: HourlyForecast[];
};

type MapClickHandlerProps = {
  onSelect: (lat: number, lon: number) => void;
};

const REGIONS = [
  { name: "Arabian Sea", coordinates: [10, 70] as [number, number] },
  { name: "Goa Coast", coordinates: [15.5, 73.8] as [number, number] },
  { name: "Bay of Bengal", coordinates: [15, 88] as [number, number] },
  { name: "Lakshadweep", coordinates: [10, 72] as [number, number] },
  { name: "Andaman Sea", coordinates: [12, 93] as [number, number] },
];

function MapClickHandler({ onSelect }: MapClickHandlerProps) {
  useMapEvents({
    click(event) {
      onSelect(
        Number(event.latlng.lat.toFixed(4)),
        Number(event.latlng.lng.toFixed(4))
      );
    },
  });

  return null;
}

function MapRecenter({ position }: { position: [number, number] }) {
  const map = useMap();

  useEffect(() => {
    map.flyTo(position, 5, { duration: 1.2 });
  }, [map, position]);

  return null;
}

function formatValue(
  value: number | null | undefined,
  decimals = 1
) {
  if (value == null || !Number.isFinite(value)) return "N/A";
  return value.toFixed(decimals);
}

export default function OceanMapBrowser({
  latitude,
  longitude,
  selectedRegion,
  onLocationSelect,
}: OceanMapProps) {
  const [position, setPosition] = useState<[number, number]>([
    Number(latitude),
    Number(longitude),
  ]);

  const [forecast, setForecast] = useState<ForecastData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Sync map position whenever dashboard coordinates change.
  useEffect(() => {
    const lat = Number(latitude);
    const lon = Number(longitude);

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

    setPosition((previous) => {
      if (previous[0] === lat && previous[1] === lon) {
        return previous;
      }

      return [lat, lon];
    });

    setForecast(null);
    setError("");
  }, [latitude, longitude]);

  function selectLocation(
    lat: number,
    lon: number,
    region = "Custom location"
  ) {
    setPosition([lat, lon]);
    setForecast(null);
    setError("");

    // Update the parent dashboard.
    onLocationSelect(lat, lon, region);
  }

  function selectRegion(region: (typeof REGIONS)[number]) {
    selectLocation(
      region.coordinates[0],
      region.coordinates[1],
      region.name
    );
  }

  // Manual map forecast analysis remains available.
  async function getForecast() {
    setLoading(true);
    setError("");
    setForecast(null);

    try {
      const url =
        `${API_BASE}/api/marine/forecast` +
        `?latitude=${position[0]}` +
        `&longitude=${position[1]}`;

      const response = await fetch(url, {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(
          "Marine forecast unavailable for this location."
        );
      }

      const result: ForecastData = await response.json();
      setForecast(result);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to fetch forecast."
      );
    } finally {
      setLoading(false);
    }
  }

  const firstHour = forecast?.forecast?.[0];

  return (
    <section className="ocean-map-panel">
      <div className="ocean-map-header">
        <div className="ocean-map-title">
          <span className="map-eyebrow">MARINE EXPLORATION</span>
          <h2>Interactive Ocean Explorer</h2>
          <p>
            Explore marine conditions across the Indian Ocean.
            Select a region or click directly on the map.
          </p>
        </div>

        <div className="map-coordinate-badge">
          <span className="coordinate-label">
            SELECTED COORDINATES
          </span>

          <strong>
            {position[0]}°, {position[1]}°
          </strong>

          <span className="coordinate-region">
            {selectedRegion}
          </span>
        </div>
      </div>

      <div className="map-region-toolbar">
        <span className="map-region-label">EXPLORE REGIONS</span>

        <div className="map-location-buttons">
          {REGIONS.map((region) => (
            <button
              key={region.name}
              className={
                selectedRegion === region.name ? "active" : ""
              }
              onClick={() => selectRegion(region)}
            >
              {region.name}
            </button>
          ))}
        </div>
      </div>

      <div className="ocean-map">
        <MapContainer
          center={position}
          zoom={4}
          minZoom={2}
          maxZoom={12}
          scrollWheelZoom
          worldCopyJump
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="&copy; OpenStreetMap contributors"
          />

          <MapClickHandler
            onSelect={(lat, lon) =>
              selectLocation(lat, lon, "Custom location")
            }
          />

          <MapRecenter position={position} />

          <Marker position={position}>
            <Popup>
              <strong>{selectedRegion}</strong>
              <br />
              Latitude: {position[0]}
              <br />
              Longitude: {position[1]}
            </Popup>
          </Marker>
        </MapContainer>

        <div className="map-overlay-badge">
          <span className="map-live-dot" />
          Interactive Map
        </div>
      </div>

      <div className="map-controls">
        <div className="map-selection-summary">
          <div>
            <span className="map-summary-label">
              CURRENT SELECTION
            </span>

            <strong>{selectedRegion}</strong>

            <span className="map-summary-coordinates">
              {position[0]}, {position[1]}
            </span>
          </div>

          <button
            className="map-forecast-button"
            onClick={getForecast}
            disabled={loading}
          >
            {loading ? "Analyzing..." : "Analyze Marine Conditions"}
          </button>
        </div>
      </div>

      {loading && (
        <div className="map-status-card map-loading-state">
          <div className="map-spinner" />
          <div>
            <strong>Analyzing marine conditions</strong>
            <p>
              Fetching forecast data for the selected coordinates...
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="map-status-card map-error">
          <strong>Forecast unavailable</strong>
          <p>{error}</p>
          <span>
            Check that the backend is running and try again.
          </span>
        </div>
      )}

      {forecast && !loading && !error && (
        <div className="map-forecast-result">
          <div className="map-result-header">
            <div>
              <span className="map-eyebrow">FORECAST SUMMARY</span>
              <h3>Marine Conditions</h3>
              <p>
                {selectedRegion} · {position[0]}°, {position[1]}°
              </p>
            </div>

            <span className="map-result-status">
              Forecast retrieved
            </span>
          </div>

          {firstHour ? (
            <div className="map-result-grid">
              <div className="map-metric-card">
                <span className="map-metric-label">
                  Wave Height
                </span>
                <strong>
                  {formatValue(firstHour.wave_height)}{" "}
                  <small>m</small>
                </strong>
              </div>

              <div className="map-metric-card">
                <span className="map-metric-label">
                  Wave Period
                </span>
                <strong>
                  {formatValue(firstHour.wave_period)}{" "}
                  <small>s</small>
                </strong>
              </div>

              <div className="map-metric-card">
                <span className="map-metric-label">
                  Wind Speed
                </span>
                <strong>
                  {formatValue(firstHour.wind_speed_10m)}{" "}
                  <small>km/h</small>
                </strong>
              </div>

              <div className="map-metric-card">
                <span className="map-metric-label">
                  Sea Temperature
                </span>
                <strong>
                  {formatValue(firstHour.sea_surface_temperature)}{" "}
                  <small>°C</small>
                </strong>
              </div>
            </div>
          ) : (
            <div className="map-empty-state">
              Forecast response received, but no hourly forecast
              values were available for display.
            </div>
          )}

          <p className="map-data-note">
            Forecast model output. Conditions may change and this
            information is not a substitute for official marine
            warnings or navigational advice.
          </p>
        </div>
      )}
    </section>
  );
}