"use client";

import { ShieldAlert, Waves, Wind, Thermometer, Droplets, ClipboardCheck, HeartPulse } from "lucide-react";

type Props = {
  waveHeight?: number | null;
  windSpeed?: number | null;
  windGust?: number | null;
  airTemperature?: number | null;
  seaTemperature?: number | null;
  precipitation?: number | null;
  location: string;
};

export default function MarineSafetyPanel({
  waveHeight,
  windSpeed,
  windGust,
  airTemperature,
  seaTemperature,
  precipitation,
  location,
}: Props) {
  const wave = waveHeight;
  const wind = windSpeed;
  const gust = windGust;

  // Educational screening thresholds only-not official safety criteria.
  const elevated = (wave != null && wave >= 1.5) || (wind != null && wind >= 25) || (gust != null && gust >= 40);
  const high = (wave != null && wave >= 2.5) || (wind != null && wind >= 40) || (gust != null && gust >= 55);

  const insufficientData = wave == null || wind == null || gust == null;
  const level = high
    ? "Conditions may be hazardous"
    : elevated
    ? "Extra caution advised"
    : insufficientData
    ? "Insufficient data � conditions unknown"
    : "No elevated indicators in available forecast";

  const colorClass = high ? "safety-high" : elevated || insufficientData ? "safety-elevated" : "safety-low";

  const precautions = high
    ? [
        "Avoid recreational water activities in these forecast conditions.",
        "Follow official marine warnings and local authorities.",
        "Do not go offshore without qualified supervision and appropriate safety planning.",
        "Postpone non-essential trips if conditions are uncertain.",
      ]
    : elevated
    ? [
        "Check official marine warnings before planning any activity.",
        "Use qualified supervision and appropriate safety equipment.",
        "Avoid exposed areas and reconsider activities if conditions worsen.",
        "Keep a communication plan and let someone know your plans.",
      ]
    : insufficientData
    ? [
        "Forecast data is incomplete; do not interpret this status as safe.",
        "Check official marine warnings and current local conditions.",
        "Do not rely on this panel alone when measurements are missing.",
        "Reassess conditions when complete forecast data is available.",
      ]
    : [
        "Check official forecasts again before heading out.",
        "Use suitable flotation and safety equipment for water activities.",
        "Stay with your group and follow local guidance.",
        "Conditions can change quickly; leave the water if they worsen.",
      ];

  const checklist = [
    "Check official marine and weather warnings",
    "Tell someone your destination and expected return",
    "Carry drinking water and sun protection",
    "Carry a charged phone in a waterproof pouch",
    "Use suitable flotation / life jacket",
    "Know local emergency contacts and exit points",
  ];

  return (
    <section className="marine-safety-panel" id="marine-safety">
      <header className="safety-header">
        <div className="safety-heading">
          <div className="safety-icon"><ShieldAlert size={22} /></div>
          <div>
            <div className="safety-kicker">OCEANCAST AI � SAFETY INTELLIGENCE</div>
            <h2>Marine Safety &amp; Health</h2>
            <p>Forecast-informed awareness for {location}</p>
          </div>
        </div>
        <span className={`safety-status ${colorClass}`}>{level}</span>
      </header>

      <div className="safety-metrics">
        <div className="safety-metric">
          <Waves size={18} />
          <span>Wave height</span>
          <strong>{waveHeight == null ? "�" : `${waveHeight.toFixed(1)} m`}</strong>
        </div>
        <div className="safety-metric">
          <Wind size={18} />
          <span>Wind / gust</span>
         <strong>
  {wind == null ? "�" : wind.toFixed(0)} / {gust == null ? "�" : gust.toFixed(0)} km/h
</strong>
        </div>
        <div className="safety-metric">
          <Thermometer size={18} />
          <span>Air / sea temperature</span>
          <strong>{airTemperature == null ? "�" : `${airTemperature.toFixed(0)}�`} / {seaTemperature == null ? "�" : `${seaTemperature.toFixed(0)}�C`}</strong>
        </div>
        <div className="safety-metric">
          <Droplets size={18} />
          <span>Precipitation</span>
          <strong>{precipitation == null ? "�" : `${precipitation.toFixed(1)} mm`}</strong>
        </div>
      </div>

      <div className="safety-content-grid">
        <article className="safety-card">
          <div className="safety-card-title"><ShieldAlert size={17} /> Precautionary guidance</div>
          <ul>
            {precautions.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </article>

        <article className="safety-card">
          <div className="safety-card-title"><HeartPulse size={17} /> Health &amp; preparedness</div>
          <ul>
            <li>Stay hydrated and take shade breaks in hot conditions.</li>
            <li>Protect yourself from sun exposure with clothing, hat and sunscreen.</li>
            <li>Stop activity and seek help if you feel unwell.</li>
            <li>For urgent medical concerns, contact local emergency services.</li>
          </ul>
        </article>
      </div>

      <article className="safety-card safety-checklist-card">
        <div className="safety-card-title"><ClipboardCheck size={17} /> Before you go checklist</div>
        <div className="safety-checklist">
          {checklist.map((item) => (
            <label key={item}>
              <input type="checkbox" />
              <span>{item}</span>
            </label>
          ))}
        </div>
      </article>

      <p className="safety-disclaimer">
        This feature uses forecast values and simplified screening thresholds for educational awareness only.
        It is not an official marine risk rating, medical advice, or a substitute for official warnings,
        local authorities, lifeguards, or qualified professionals.
      </p>
    </section>
  );
}








