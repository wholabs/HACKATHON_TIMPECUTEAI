"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap } from "leaflet";

type VolcanoLocation = {
  code: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  activityStatus: string | null;
  lastFetchedAt: string;
};

type EvacuationLocation = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  status: "OPEN" | "FULL" | "CLOSED";
  occupancy: number;
  availableCapacity: number;
};

type AidLocation = {
  id: string;
  item: string;
  quantity: number;
  fulfilled: number;
  unit: string;
  priority?: string;
  status?: string;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

type GeoJsonPosition = [number, number, ...number[]];
type GeoJsonRing = GeoJsonPosition[];
type GeoJsonPolygon = GeoJsonRing[];
type GeoJsonGeometry =
  | { type: "Polygon"; coordinates: GeoJsonPolygon }
  | { type: "MultiPolygon"; coordinates: GeoJsonPolygon[] };

type HazardZoneLocation = {
  id: string;
  name: string;
  volcanoCode: string;
  geometryGeoJson?: unknown;
};

type CurrentLocation = {
  latitude: number;
  longitude: number;
};

type MapLayer = "all" | "volcanoes" | "zones" | "evacuation" | "aid";

type DisasterMapProps = {
  activeLayer: MapLayer;
  volcanoes: VolcanoLocation[];
  zones: HazardZoneLocation[];
  evacuationPoints: EvacuationLocation[];
  aidNeeds: AidLocation[];
  currentLocation?: CurrentLocation;
};

const defaultTileUrl =
  "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPosition(value: unknown): value is GeoJsonPosition {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    typeof value[0] === "number" &&
    Number.isFinite(value[0]) &&
    value[0] >= -180 &&
    value[0] <= 180 &&
    typeof value[1] === "number" &&
    Number.isFinite(value[1]) &&
    value[1] >= -90 &&
    value[1] <= 90
  );
}

function parseGeometry(value: unknown): GeoJsonGeometry | undefined {
  if (!isRecord(value) || !Array.isArray(value.coordinates)) return undefined;
  if (value.type !== "Polygon" && value.type !== "MultiPolygon") return undefined;

  const polygons =
    value.type === "Polygon" ? [value.coordinates] : value.coordinates;
  if (
    !polygons.length ||
    polygons.some(
      (polygon) =>
        !Array.isArray(polygon) ||
        !polygon.length ||
        polygon.some(
          (ring) =>
            !Array.isArray(ring) ||
            ring.length < 4 ||
            !ring.every(isPosition),
        ),
    )
  ) {
    return undefined;
  }

  return value.type === "Polygon"
    ? { type: "Polygon", coordinates: value.coordinates as GeoJsonPolygon }
    : {
        type: "MultiPolygon",
        coordinates: value.coordinates as GeoJsonPolygon[],
      };
}

function volcanoColor(status: string | null) {
  const normalized = status?.toLowerCase() ?? "";
  if (normalized.includes("level iv") || normalized.includes("awas")) {
    return "#dc2626";
  }
  if (normalized.includes("level iii") || normalized.includes("siaga")) {
    return "#ea580c";
  }
  if (normalized.includes("level ii") || normalized.includes("waspada")) {
    return "#eab308";
  }
  return "#16a34a";
}

function popupContent(title: string, lines: string[]) {
  const container = document.createElement("div");
  const heading = document.createElement("strong");
  heading.textContent = title;
  container.append(heading);

  for (const line of lines) {
    const paragraph = document.createElement("p");
    paragraph.textContent = line;
    container.append(paragraph);
  }

  return container;
}

export default function DisasterMap({
  activeLayer,
  volcanoes,
  zones,
  evacuationPoints,
  aidNeeds,
  currentLocation,
}: DisasterMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const dataLayerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    let map: LeafletMap | undefined;

    void import("leaflet")
      .then((leaflet) => {
        if (cancelled || !containerRef.current) return;

        map = leaflet.map(containerRef.current, {
          center: [-2.5, 118],
          zoom: 5,
          minZoom: 4,
          maxZoom: 19,
        });
        leaflet
          .tileLayer(
            process.env.NEXT_PUBLIC_MAP_TILE_URL?.trim() || defaultTileUrl,
            {
              maxZoom: 19,
              attribution:
                '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
            },
          )
          .addTo(map);

        mapRef.current = map;
        leafletRef.current = leaflet;
        dataLayerRef.current = leaflet.layerGroup().addTo(map);
        setMapReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setMapError("Peta gagal dimuat. Periksa koneksi internet lalu coba lagi.");
        }
      });

    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      leafletRef.current = null;
      dataLayerRef.current = null;
      setMapReady(false);
    };
  }, []);

  useEffect(() => {
    const leaflet = leafletRef.current;
    const dataLayer = dataLayerRef.current;
    if (!mapReady || !leaflet || !dataLayer) return;

    dataLayer.clearLayers();

    if (activeLayer === "all" || activeLayer === "zones") {
      for (const zone of zones) {
        const geometry = parseGeometry(zone.geometryGeoJson);
        if (!geometry) continue;

        const polygons =
          geometry.type === "Polygon"
            ? [geometry.coordinates]
            : geometry.coordinates;
        for (const polygon of polygons) {
          const rings = polygon.map((ring) =>
            ring.map(([longitude, latitude]) => [latitude, longitude] as [number, number]),
          );
          leaflet
            .polygon(rings, {
              color: "#b91c1c",
              fillColor: "#ef4444",
              fillOpacity: 0.2,
              weight: 2,
            })
            .bindPopup(popupContent(zone.name, [zone.volcanoCode, "Zona bahaya terverifikasi"]))
            .addTo(dataLayer);
        }
      }
    }

    if (activeLayer === "all" || activeLayer === "volcanoes") {
      for (const volcano of volcanoes) {
        if (
          volcano.latitude === null ||
          volcano.longitude === null ||
          !Number.isFinite(volcano.latitude) ||
          !Number.isFinite(volcano.longitude)
        ) {
          continue;
        }

        leaflet
          .circleMarker([volcano.latitude, volcano.longitude], {
            radius: 8,
            color: "#ffffff",
            weight: 2,
            fillColor: volcanoColor(volcano.activityStatus),
            fillOpacity: 0.95,
          })
          .bindPopup(
            popupContent(volcano.name, [
              volcano.code,
              volcano.activityStatus ?? "Status resmi belum tersedia",
              `Pembaruan sumber: ${new Date(volcano.lastFetchedAt).toLocaleString("id-ID")}`,
            ]),
          )
          .addTo(dataLayer);
      }
    }

    if (activeLayer === "all" || activeLayer === "evacuation") {
      for (const point of evacuationPoints) {
        leaflet
          .circleMarker([point.latitude, point.longitude], {
            radius: 7,
            color: "#ffffff",
            weight: 2,
            fillColor:
              point.status === "OPEN"
                ? "#16a34a"
                : point.status === "FULL"
                  ? "#dc2626"
                  : "#64748b",
            fillOpacity: 0.95,
          })
          .bindPopup(
            popupContent(point.name, [
              point.address,
              `Status: ${point.status === "OPEN" ? "Buka" : point.status === "FULL" ? "Penuh" : "Tutup"}`,
              `Terisi ${point.occupancy}; tersedia ${point.availableCapacity}`,
            ]),
          )
          .addTo(dataLayer);
      }
    }

    if (activeLayer === "all" || activeLayer === "aid") {
      for (const need of aidNeeds) {
        if (
          need.latitude == null ||
          need.longitude == null ||
          !Number.isFinite(need.latitude) ||
          !Number.isFinite(need.longitude)
        ) {
          continue;
        }

        leaflet
          .circleMarker([need.latitude, need.longitude], {
            radius: 7,
            color: "#ffffff",
            weight: 2,
            fillColor:
              need.status === "FULFILLED"
                ? "#16a34a"
                : need.status === "REJECTED"
                  ? "#dc2626"
                  : need.status === "APPROVED" ||
                      need.status === "PARTIALLY_FULFILLED"
                    ? "#2563eb"
                    : "#ea580c",
            fillOpacity: 0.95,
          })
          .bindPopup(
            popupContent(need.item, [
              need.district ?? "Wilayah belum dicantumkan",
              `${Math.max(0, need.quantity - need.fulfilled)} ${need.unit} masih dibutuhkan`,
              `Prioritas: ${need.priority ?? "belum ditentukan"}`,
              `Status: ${need.status ?? "belum ditentukan"}`,
            ]),
          )
          .addTo(dataLayer);
      }
    }

    if (currentLocation) {
      leaflet
        .circleMarker([currentLocation.latitude, currentLocation.longitude], {
          radius: 9,
          color: "#ffffff",
          weight: 3,
          fillColor: "#2563eb",
          fillOpacity: 1,
        })
        .bindPopup(popupContent("Lokasi Anda", ["Lokasi hanya digunakan di peta pada sesi ini."]))
        .addTo(dataLayer);
    }
  }, [
    activeLayer,
    aidNeeds,
    currentLocation,
    evacuationPoints,
    mapReady,
    volcanoes,
    zones,
  ]);

  useEffect(() => {
    if (!mapReady || !currentLocation || !mapRef.current) return;
    mapRef.current.flyTo(
      [currentLocation.latitude, currentLocation.longitude],
      Math.max(mapRef.current.getZoom(), 11),
      { duration: 0.7 },
    );
  }, [currentLocation, mapReady]);

  return (
    <div className="relative h-full min-h-[420px] w-full">
      <div
        aria-label="Peta Indonesia OpenStreetMap dengan titik gunung api dan layanan bencana"
        className="leaflet-container h-full min-h-[420px] w-full"
        ref={containerRef}
        role="application"
      />
      {mapError && (
        <p
          className="absolute inset-x-4 top-4 z-[1000] rounded-xl bg-white px-4 py-3 text-sm text-red-700 shadow"
          role="alert"
        >
          {mapError}
        </p>
      )}
    </div>
  );
}
