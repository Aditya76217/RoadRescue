"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  label: string;
  color?: "blue" | "red" | "green" | "navy";
}

interface RoadRescueMapProps {
  center: [number, number];
  zoom?: number;
  markers?: MapMarker[];
  routePolyline?: [number, number][];
  onMapClick?: (lat: number, lng: number) => void;
  heightClassName?: string;
}

const COLOR_HEX: Record<NonNullable<MapMarker["color"]>, string> = {
  blue: "#2563eb",
  red: "#dc2626",
  green: "#059669",
  navy: "#0a1628",
};

function createPinIcon(color: NonNullable<MapMarker["color"]>) {
  const hex = COLOR_HEX[color];
  return L.divIcon({
    className: "roadrescue-pin",
    html: `<div style="width:20px;height:20px;border-radius:9999px;background:${hex};border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

export default function RoadRescueMap({
  center,
  zoom = 13,
  markers = [],
  routePolyline = [],
  onMapClick,
  heightClassName = "h-72",
}: RoadRescueMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const clickHandlerRef = useRef(onMapClick);

  useEffect(() => {
    clickHandlerRef.current = onMapClick;
  }, [onMapClick]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView(center, zoom);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    map.on("click", (e: L.LeafletMouseEvent) => {
      clickHandlerRef.current?.(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    layerGroupRef.current = group;

    const invalidateTimer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      clearTimeout(invalidateTimer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const boundsPoints: [number, number][] = [];

    for (const m of markers) {
      const marker = L.marker([m.lat, m.lng], {
        icon: createPinIcon(m.color ?? "blue"),
      }).bindPopup(m.label);
      marker.addTo(group);
      boundsPoints.push([m.lat, m.lng]);
    }

    if (routePolyline.length > 1) {
      L.polyline(routePolyline, {
        color: "#2563eb",
        weight: 4,
        opacity: 0.85,
      }).addTo(group);
      boundsPoints.push(...routePolyline);
    }

    if (boundsPoints.length >= 2) {
      map.fitBounds(boundsPoints, { padding: [36, 36], maxZoom: 15 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], zoom);
    } else {
      map.setView(center, zoom);
    }
  }, [center, zoom, markers, routePolyline]);

  return (
    <div
      ref={containerRef}
      className={`w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100 ${heightClassName}`}
    />
  );
}
