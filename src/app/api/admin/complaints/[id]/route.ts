import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

const complaintUpdateSchema = z.object({
  status: z.enum(["open", "investigating", "resolved", "dismissed"]),
  admin_notes: z.string().max(500).optional().nullable(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = await getCurrentUserProfile();
  if (!session || session.profile.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = complaintUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid complaint update" }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const complaint = db.complaints.find((c) => c.id === id);
    if (!complaint) {
      return NextResponse.json({ error: "Complaint not found" }, { status: 404 });
    }
    complaint.status = parsed.data.status;
    complaint.admin_notes = parsed.data.admin_notes?.trim() || null;
    complaint.resolved_by = session.userId;
    complaint.updated_at = new Date().toISOString();
    writeDemoDb(db);
    return NextResponse.json({ complaint });
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("complaints")
    .update({
      status: parsed.data.status,
      admin_notes: parsed.data.admin_notes?.trim() || null,
      resolved_by: session.userId,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ complaint: data });
}
