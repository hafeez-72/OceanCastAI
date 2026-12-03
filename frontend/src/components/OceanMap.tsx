"use client";

import dynamic from "next/dynamic";

export type OceanMapProps = {
  latitude: string;
  longitude: string;
  selectedRegion: string;
  onLocationSelect: (
    lat: number,
    lon: number,
    region: string
  ) => void;
};

const MapBrowser = dynamic(
  () => import("./OceanMapBrowser"),
  {
    ssr: false,
    loading: () => (
      <div className="ocean-map-loading">
        Loading interactive ocean map...
      </div>
    ),
  }
);

export default function OceanMap(props: OceanMapProps) {
  return <MapBrowser {...props} />;
}
