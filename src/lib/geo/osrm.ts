import { getOsrmBaseUrl } from "@/lib/env";
import type { Coordinates } from "./haversine";

export interface OsrmRouteResult {
  available: boolean;
  roadDistanceKm: number | null;
  etaMinutes: number | null;
  geometry: [number, number][]; // [lat, lng] pairs for Leaflet Polyline
  source: "osrm" | "unavailable";
}

export async function fetchOsrmRoute(
  from: Coordinates,
  to: Coordinates
): Promise<OsrmRouteResult> {
  const baseUrl = getOsrmBaseUrl().replace(/\/$/, "");
  const url = `${baseUrl}/route/v1/driving/${from.longitude},${from.latitude};${to.longitude},${to.latitude}?overview=full&geometries=geojson`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        available: false,
        roadDistanceKm: null,
        etaMinutes: null,
        geometry: [],
        source: "unavailable",
      };
    }

    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route) {
      return {
        available: false,
        roadDistanceKm: null,
        etaMinutes: null,
        geometry: [],
        source: "unavailable",
      };
    }

    const coords: [number, number][] = (
      route.geometry?.coordinates ?? []
    ).map(([lng, lat]: [number, number]) => [lat, lng]);

    return {
      available: true,
      roadDistanceKm: Number((route.distance / 1000).toFixed(2)),
      etaMinutes: Math.max(1, Math.round(route.duration / 60)),
      geometry: coords,
      source: "osrm",
    };
  } catch {
    return {
      available: false,
      roadDistanceKm: null,
      etaMinutes: null,
      geometry: [],
      source: "unavailable",
    };
  }
}
