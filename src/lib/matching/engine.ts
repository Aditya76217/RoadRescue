import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { fetchOsrmRoute } from "@/lib/geo/osrm";

export interface DispatchResult {
  matched: boolean;
  reason?: string;
  assignment_id?: string;
  provider_id?: string;
  business_name?: string;
  haversine_distance_km?: number;
  attempt_number?: number;
  expires_at?: string;
}

/**
 * Invokes the atomic PostgreSQL `assign_nearest_provider` RPC and enriches
 * the matched service request with OSRM road distance, ETA, and estimated cost
 * when OSRM routing is reachable.
 */
export async function dispatchNearestProvider(
  requestId: string,
  offerTtlSeconds = 90
): Promise<DispatchResult> {
  const admin = createSupabaseAdminClient();

  const { data, error } = await admin.rpc("assign_nearest_provider", {
    p_request_id: requestId,
    p_offer_ttl_seconds: offerTtlSeconds,
  });

  if (error || !data) {
    return {
      matched: false,
      reason: error?.message ?? "matching_rpc_failed",
    };
  }

  const result = data as DispatchResult;

  if (result.matched && result.provider_id) {
    // Attempt OSRM road route calculation between provider location and breakdown point
    const [reqRes, locRes] = await Promise.all([
      admin
        .from("service_requests")
        .select("breakdown_lat, breakdown_lng, category_slug")
        .eq("id", requestId)
        .single(),
      admin
        .from("provider_locations")
        .select("latitude, longitude")
        .eq("provider_id", result.provider_id)
        .maybeSingle(),
    ]);

    if (reqRes.data && locRes.data) {
      const route = await fetchOsrmRoute(
        { latitude: locRes.data.latitude, longitude: locRes.data.longitude },
        {
          latitude: reqRes.data.breakdown_lat,
          longitude: reqRes.data.breakdown_lng,
        }
      );

      const { data: cat } = await admin
        .from("service_categories")
        .select("base_price, per_km_rate")
        .eq("slug", reqRes.data.category_slug)
        .single();

      const distanceForEstimate =
        route.roadDistanceKm ?? result.haversine_distance_km ?? 0;
      const estimatedCost = cat
        ? Math.round(
            Number(cat.base_price) +
              distanceForEstimate * Number(cat.per_km_rate)
          )
        : null;

      await admin
        .from("service_requests")
        .update({
          road_distance_km: route.roadDistanceKm,
          estimated_eta_minutes: route.etaMinutes,
          ...(estimatedCost != null ? { estimated_cost: estimatedCost } : {}),
        })
        .eq("id", requestId);
    }
  }

  return result;
}
