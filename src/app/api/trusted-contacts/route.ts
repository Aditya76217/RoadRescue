import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

const contactSchema = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().min(7).max(20),
  relationship: z.string().max(50).optional().nullable(),
  email: z.string().email().optional().or(z.literal("")).nullable(),
});

export async function GET() {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const contacts = db.trusted_contacts.filter(
      (c) => c.driver_id === session.userId
    );
    return NextResponse.json({ contacts });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("trusted_contacts")
    .select("*")
    .eq("driver_id", session.userId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ contacts: data ?? [] });
}

export async function POST(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid contact details", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const now = new Date().toISOString();
    const contact = {
      id: crypto.randomUUID(),
      driver_id: session.userId,
      name: parsed.data.name.trim(),
      phone: parsed.data.phone.trim(),
      relationship: parsed.data.relationship?.trim() || null,
      email: parsed.data.email?.trim() || null,
      created_at: now,
      updated_at: now,
    };
    db.trusted_contacts.unshift(contact);
    writeDemoDb(db);
    return NextResponse.json({ contact }, { status: 201 });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("trusted_contacts")
    .insert({
      driver_id: session.userId,
      name: parsed.data.name.trim(),
      phone: parsed.data.phone.trim(),
      relationship: parsed.data.relationship?.trim() || null,
      email: parsed.data.email?.trim() || null,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ contact: data }, { status: 201 });
}
