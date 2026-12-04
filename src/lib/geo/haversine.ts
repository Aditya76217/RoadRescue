export const EARTH_RADIUS_KM = 6371;

export interface Coordinates {
  latitude: number;
  longitude: number;
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Exact Haversine geographical (straight-line / great-circle) distance in kilometers.
 * Do NOT present this as road driving distance; use OSRM for road distance.
 */
export function calculateHaversineKm(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));

  return Number((EARTH_RADIUS_KM * c).toFixed(3));
}

export interface ProviderCandidate {
  providerId: string;
  businessName: string;
  latitude: number;
  longitude: number;
  ratingAvg: number;
  completedJobs: number;
  serviceRadiusKm: number;
  verificationStatus: string;
  isAvailable: boolean;
  offeredCategories: string[];
  hasActiveJob?: boolean;
}

export interface RankedProviderMatch {
  providerId: string;
  businessName: string;
  haversineDistanceKm: number;
  matchScore: number;
  ratingAvg: number;
}

/**
 * Computes composite matching score (lower is better):
 * geographical distance + penalty for rating below 5.0 stars.
 */
export function computeMatchScore(
  haversineDistanceKm: number,
  ratingAvg: number
): number {
  const clampedRating = Math.max(0, Math.min(5, ratingAvg));
  return Number((haversineDistanceKm + (5 - clampedRating) * 1.5).toFixed(4));
}

/**
 * Filters and ranks eligible providers for a breakdown request.
 */
export function rankEligibleProviders(
  breakdown: Coordinates,
  categorySlug: string,
  candidates: ProviderCandidate[],
  excludedProviderIds: string[] = []
): RankedProviderMatch[] {
  const excluded = new Set(excludedProviderIds);

  return candidates
    .filter((c) => {
      if (excluded.has(c.providerId)) return false;
      if (c.verificationStatus !== "verified") return false;
      if (!c.isAvailable) return false;
      if (c.hasActiveJob) return false;
      if (!c.offeredCategories.includes(categorySlug)) return false;
      const dist = calculateHaversineKm(breakdown, {
        latitude: c.latitude,
        longitude: c.longitude,
      });
      return dist <= c.serviceRadiusKm;
    })
    .map((c) => {
      const dist = calculateHaversineKm(breakdown, {
        latitude: c.latitude,
        longitude: c.longitude,
      });
      return {
        providerId: c.providerId,
        businessName: c.businessName,
        haversineDistanceKm: dist,
        matchScore: computeMatchScore(dist, c.ratingAvg),
        ratingAvg: c.ratingAvg,
      };
    })
    .sort((a, b) => {
      if (a.matchScore !== b.matchScore) return a.matchScore - b.matchScore;
      return b.ratingAvg - a.ratingAvg;
    });
}
