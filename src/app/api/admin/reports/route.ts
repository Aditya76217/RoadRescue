import { NextResponse } from "next/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readDemoDb } from "@/lib/demo-store";

export async function GET() {
  const session = await getCurrentUserProfile();
  if (!session || session.profile.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const rows = isSupabaseConfigured()
    ? (
        await createSupabaseAdminClient()
          .from("service_requests")
          .select(
            "id, category_slug, status, straight_line_distance_km, road_distance_km, estimated_cost, final_cost, created_at, matched_at, accepted_at, arrived_at, completed_at"
          )
          .order("created_at", { ascending: false })
      ).data ?? []
    : readDemoDb().service_requests;

  const header = [
    "request_id",
    "category",
    "status",
    "haversine_km",
    "road_km",
    "estimated_cost_inr",
    "final_cost_inr",
    "created_at",
    "accepted_at",
    "arrived_at",
    "completed_at",
  ].join(",");

  const csvLines = rows.map((r) =>
    [
      r.id,
      r.category_slug,
      r.status,
      r.straight_line_distance_km ?? "",
      r.road_distance_km ?? "",
      r.estimated_cost ?? "",
      r.final_cost ?? "",
      r.created_at,
      r.accepted_at ?? "",
      r.arrived_at ?? "",
      r.completed_at ?? "",
    ].join(",")
  );

  const csv = [header, ...csvLines].join("\n");
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="roadrescue-requests-report.csv"',
    },
  });
}
