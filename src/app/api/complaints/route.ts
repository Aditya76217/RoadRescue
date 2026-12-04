import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

const complaintSchema = z.object({
  request_id: z.string().uuid().optional().nullable(),
  against_provider_id: z.string().uuid().optional().nullable(),
  subject: z.string().min(4).max(140),
  description: z.string().min(8).max(1500),
});

export async function POST(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = complaintSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid complaint payload" }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const now = new Date().toISOString();
    const complaint = {
      id: crypto.randomUUID(),
      request_id: parsed.data.request_id ?? null,
      reporter_id: session.userId,
      against_provider_id: parsed.data.against_provider_id ?? null,
      subject: parsed.data.subject.trim(),
      description: parsed.data.description.trim(),
      status: "open" as const,
      admin_notes: null,
      resolved_by: null,
      created_at: now,
      updated_at: now,
    };
    db.complaints.unshift(complaint);
    writeDemoDb(db);
    return NextResponse.json({ complaint }, { status: 201 });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("complaints")
    .insert({
      request_id: parsed.data.request_id ?? null,
      reporter_id: session.userId,
      against_provider_id: parsed.data.against_provider_id ?? null,
      subject: parsed.data.subject.trim(),
      description: parsed.data.description.trim(),
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ complaint: data }, { status: 201 });
}
