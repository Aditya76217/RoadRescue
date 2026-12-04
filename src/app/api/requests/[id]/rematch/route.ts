import { NextResponse } from "next/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { dispatchNearestProvider } from "@/lib/matching/engine";
import {
  demoDispatchNearestProvider,
  readDemoDb,
  writeDemoDb,
} from "@/lib/demo-store";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const reqRow = db.service_requests.find((r) => r.id === id);
    if (!reqRow) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }
    if (reqRow.driver_id !== session.userId && session.profile.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const nowIso = new Date().toISOString();
    for (const a of db.request_assignments) {
      if (a.request_id === id && a.status === "offered") {
        a.status = "timed_out";
        a.responded_at = nowIso;
        a.updated_at = nowIso;
      }
    }
    writeDemoDb(db);

    const match = await demoDispatchNearestProvider(id);
    return NextResponse.json({ match });
  }

  const supabase = await createSupabaseServerClient();
  const { data: reqRow } = await supabase
    .from("service_requests")
    .select("id, driver_id, status")
    .eq("id", id)
    .single();

  if (!reqRow) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }

  if (reqRow.driver_id !== session.userId && session.profile.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();
  await admin
    .from("request_assignments")
    .update({ status: "timed_out", responded_at: new Date().toISOString() })
    .eq("request_id", id)
    .eq("status", "offered")
    .lte("expires_at", new Date().toISOString());

  const match = await dispatchNearestProvider(id);
  return NextResponse.json({ match });
}
