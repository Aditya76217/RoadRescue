import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const reason =
    typeof body.reason === "string" && body.reason.trim()
      ? body.reason.trim()
      : "Cancelled by driver";

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const reqRow = db.service_requests.find((r) => r.id === id);
    if (!reqRow) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }
    if (reqRow.driver_id !== session.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (["completed", "cancelled"].includes(reqRow.status)) {
      return NextResponse.json(
        { error: `Cannot cancel a ${reqRow.status} request` },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    for (const a of db.request_assignments) {
      if (a.request_id === id && ["offered", "accepted"].includes(a.status)) {
        a.status = "cancelled";
        a.responded_at = now;
        a.updated_at = now;
      }
    }

    reqRow.status = "cancelled";
    reqRow.cancellation_reason = reason;
    reqRow.updated_at = now;

    if (reqRow.assigned_provider_id) {
      const prov = db.service_providers.find(
        (p) => p.id === reqRow.assigned_provider_id
      );
      if (prov) {
        db.notifications.unshift({
          id: crypto.randomUUID(),
          user_id: prov.user_id,
          title: "Request Cancelled",
          message: `Driver cancelled request: ${reason}`,
          type: "warning",
          related_request_id: id,
          is_read: false,
          created_at: now,
        });
      }
    }
    writeDemoDb(db);
    return NextResponse.json({ request: reqRow });
  }

  const supabase = await createSupabaseServerClient();
  const { data: reqRow } = await supabase
    .from("service_requests")
    .select("*")
    .eq("id", id)
    .single();

  if (!reqRow) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }

  if (reqRow.driver_id !== session.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (["completed", "cancelled"].includes(reqRow.status)) {
    return NextResponse.json(
      { error: `Cannot cancel a ${reqRow.status} request` },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  await admin
    .from("request_assignments")
    .update({ status: "cancelled", responded_at: new Date().toISOString() })
    .eq("request_id", id)
    .in("status", ["offered", "accepted"]);

  const { data: updated, error } = await admin
    .from("service_requests")
    .update({
      status: "cancelled",
      cancellation_reason: reason,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (reqRow.assigned_provider_id) {
    const { data: prov } = await admin
      .from("service_providers")
      .select("user_id")
      .eq("id", reqRow.assigned_provider_id)
      .single();
    if (prov) {
      await admin.from("notifications").insert({
        user_id: prov.user_id,
        title: "Request Cancelled",
        message: `Driver cancelled request: ${reason}`,
        type: "warning",
        related_request_id: id,
      });
    }
  }

  return NextResponse.json({ request: updated });
}
