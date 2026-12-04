import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  demoDispatchNearestProvider,
  readDemoDb,
  writeDemoDb,
} from "@/lib/demo-store";

const respondSchema = z.object({
  accept: z.boolean(),
  rejection_reason: z.string().max(250).optional().nullable(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = respondSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const provider = db.service_providers.find(
      (sp) => sp.user_id === session.userId
    );
    if (!provider) {
      return NextResponse.json(
        { error: "provider_profile_not_found" },
        { status: 404 }
      );
    }
    if (provider.verification_status !== "verified") {
      return NextResponse.json(
        { error: "provider_not_verified" },
        { status: 403 }
      );
    }

    const assignment = db.request_assignments.find(
      (a) => a.id === id && a.provider_id === provider.id
    );
    if (!assignment) {
      return NextResponse.json(
        { error: "assignment_not_found" },
        { status: 404 }
      );
    }
    if (assignment.status !== "offered") {
      return NextResponse.json(
        { error: "assignment_no_longer_offered" },
        { status: 409 }
      );
    }

    const reqRow = db.service_requests.find(
      (r) => r.id === assignment.request_id
    );
    if (!reqRow) {
      return NextResponse.json({ error: "request_not_found" }, { status: 404 });
    }

    const now = new Date().toISOString();

    if (parsed.data.accept) {
      const alreadyBusy = db.service_requests.some(
        (r) =>
          r.assigned_provider_id === provider.id &&
          r.id !== reqRow.id &&
          [
            "provider_accepted",
            "provider_on_the_way",
            "provider_arrived",
            "in_progress",
          ].includes(r.status)
      );
      if (alreadyBusy) {
        return NextResponse.json(
          { error: "provider_already_has_active_job" },
          { status: 409 }
        );
      }

      assignment.status = "accepted";
      assignment.responded_at = now;
      assignment.updated_at = now;

      reqRow.status = "provider_accepted";
      reqRow.assigned_provider_id = provider.id;
      reqRow.accepted_at = now;
      reqRow.updated_at = now;

      db.notifications.unshift({
        id: crypto.randomUUID(),
        user_id: reqRow.driver_id,
        title: "Provider Accepted Your Request",
        message: `${provider.business_name} accepted your request and is preparing to depart.`,
        type: "success",
        related_request_id: reqRow.id,
        is_read: false,
        created_at: now,
      });

      writeDemoDb(db);
      return NextResponse.json({
        result: { ok: true, action: "accepted", request_id: reqRow.id },
      });
    } else {
      assignment.status = "rejected";
      assignment.responded_at = now;
      assignment.rejection_reason =
        parsed.data.rejection_reason || "Declined by provider";
      assignment.updated_at = now;

      reqRow.status = "searching";
      reqRow.assigned_provider_id = null;
      reqRow.updated_at = now;

      db.notifications.unshift({
        id: crypto.randomUUID(),
        user_id: reqRow.driver_id,
        title: "Reassigning Provider",
        message: `${provider.business_name} could not take the job. Trying the next closest verified provider...`,
        type: "warning",
        related_request_id: reqRow.id,
        is_read: false,
        created_at: now,
      });

      writeDemoDb(db);
      const reassignment = await demoDispatchNearestProvider(reqRow.id);
      return NextResponse.json({
        result: {
          ok: true,
          action: "rejected",
          request_id: reqRow.id,
          reassignment,
        },
      });
    }
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc("respond_to_assignment", {
    p_assignment_id: id,
    p_provider_user_id: session.userId,
    p_accept: parsed.data.accept,
    p_rejection_reason: parsed.data.rejection_reason ?? null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (data && data.ok === false) {
    return NextResponse.json({ error: data.error, details: data }, { status: 409 });
  }

  return NextResponse.json({ result: data });
}
