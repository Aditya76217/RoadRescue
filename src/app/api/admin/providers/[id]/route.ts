import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

const verifySchema = z.object({
  verification_status: z.enum(["verified", "rejected", "suspended", "pending"]),
  verification_notes: z.string().max(400).optional().nullable(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = await getCurrentUserProfile();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.profile.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid verification payload" }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const prov = db.service_providers.find((p) => p.id === id);
    if (!prov) {
      return NextResponse.json({ error: "Provider not found" }, { status: 404 });
    }
    const now = new Date().toISOString();
    prov.verification_status = parsed.data.verification_status;
    prov.verification_notes = parsed.data.verification_notes?.trim() || null;
    prov.verified_by = session.userId;
    prov.verified_at =
      parsed.data.verification_status === "verified" ? now : null;
    if (parsed.data.verification_status !== "verified") {
      prov.is_available = false;
    }
    prov.updated_at = now;

    db.notifications.unshift({
      id: crypto.randomUUID(),
      user_id: prov.user_id,
      title: `Provider Account ${parsed.data.verification_status.toUpperCase()}`,
      message:
        parsed.data.verification_status === "verified"
          ? "Your service provider account has been verified. You can now go Online to accept requests."
          : `Your provider status is now ${parsed.data.verification_status}. ${
              parsed.data.verification_notes ?? ""
            }`,
      type:
        parsed.data.verification_status === "verified" ? "success" : "warning",
      related_request_id: null,
      is_read: false,
      created_at: now,
    });
    writeDemoDb(db);
    return NextResponse.json({ provider: prov });
  }

  const admin = createSupabaseAdminClient();
  const updates: Record<string, unknown> = {
    verification_status: parsed.data.verification_status,
    verification_notes: parsed.data.verification_notes?.trim() || null,
    verified_by: session.userId,
    verified_at:
      parsed.data.verification_status === "verified"
        ? new Date().toISOString()
        : null,
  };
  if (parsed.data.verification_status !== "verified") {
    updates.is_available = false;
  }

  const { data: provider, error } = await admin
    .from("service_providers")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();

  if (error || !provider) {
    return NextResponse.json(
      { error: error?.message ?? "Provider not found" },
      { status: 400 }
    );
  }

  await admin.from("notifications").insert({
    user_id: provider.user_id,
    title: `Provider Account ${parsed.data.verification_status.toUpperCase()}`,
    message:
      parsed.data.verification_status === "verified"
        ? "Your service provider account has been verified. You can now go Online to accept requests."
        : `Your provider status is now ${parsed.data.verification_status}. ${
            parsed.data.verification_notes ?? ""
          }`,
    type: parsed.data.verification_status === "verified" ? "success" : "warning",
  });

  return NextResponse.json({ provider });
}
