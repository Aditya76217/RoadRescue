import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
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

const createRequestSchema = z.object({
  category_slug: z.string().min(2).max(50),
  vehicle_id: z.string().uuid().optional().nullable(),
  problem_description: z.string().min(5).max(1000),
  additional_instructions: z.string().max(500).optional().nullable(),
  breakdown_lat: z.coerce.number().min(-90).max(90),
  breakdown_lng: z.coerce.number().min(-180).max(180),
  breakdown_address: z.string().max(250).optional().nullable(),
  image_urls: z.array(z.string().url()).max(5).optional().default([]),
});

export async function GET() {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const requests = db.service_requests.filter(
      (r) => r.driver_id === session.userId
    );
    return NextResponse.json({ requests });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("service_requests")
    .select("*")
    .eq("driver_id", session.userId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ requests: data ?? [] });
}

export async function POST(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = createRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request fields", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const category = db.service_categories.find(
      (c) => c.slug === parsed.data.category_slug && c.is_active
    );
    if (!category) {
      return NextResponse.json(
        { error: "Selected service category is not available." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const reqId = crypto.randomUUID();
    db.service_requests.unshift({
      id: reqId,
      driver_id: session.userId,
      vehicle_id: parsed.data.vehicle_id ?? null,
      assigned_provider_id: null,
      category_slug: parsed.data.category_slug,
      problem_description: parsed.data.problem_description.trim(),
      additional_instructions:
        parsed.data.additional_instructions?.trim() || null,
      image_urls: parsed.data.image_urls,
      breakdown_lat: parsed.data.breakdown_lat,
      breakdown_lng: parsed.data.breakdown_lng,
      breakdown_address: parsed.data.breakdown_address?.trim() || null,
      status: "searching",
      straight_line_distance_km: null,
      road_distance_km: null,
      estimated_eta_minutes: null,
      estimated_cost: category.base_price,
      final_cost: null,
      cancellation_reason: null,
      matched_at: null,
      accepted_at: null,
      arrived_at: null,
      completed_at: null,
      created_at: now,
      updated_at: now,
    });
    writeDemoDb(db);

    const match = await demoDispatchNearestProvider(reqId);
    const updatedDb = readDemoDb();
    const finalReq = updatedDb.service_requests.find((r) => r.id === reqId);

    return NextResponse.json(
      { request: finalReq, match },
      { status: 201 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: category } = await supabase
    .from("service_categories")
    .select("*")
    .eq("slug", parsed.data.category_slug)
    .eq("is_active", true)
    .single();

  if (!category) {
    return NextResponse.json(
      { error: "Selected service category is not available." },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();

  const { data: createdReq, error: insertErr } = await admin
    .from("service_requests")
    .insert({
      driver_id: session.userId,
      vehicle_id: parsed.data.vehicle_id ?? null,
      category_slug: parsed.data.category_slug,
      problem_description: parsed.data.problem_description.trim(),
      additional_instructions: parsed.data.additional_instructions?.trim() || null,
      breakdown_lat: parsed.data.breakdown_lat,
      breakdown_lng: parsed.data.breakdown_lng,
      breakdown_address: parsed.data.breakdown_address?.trim() || null,
      image_urls: parsed.data.image_urls,
      status: "searching",
      estimated_cost: category.base_price,
    })
    .select("*")
    .single();

  if (insertErr || !createdReq) {
    return NextResponse.json(
      { error: insertErr?.message ?? "Could not create request" },
      { status: 400 }
    );
  }

  const matchResult = await dispatchNearestProvider(createdReq.id);

  const { data: finalReq } = await admin
    .from("service_requests")
    .select("*")
    .eq("id", createdReq.id)
    .single();

  return NextResponse.json(
    {
      request: finalReq ?? createdReq,
      match: matchResult,
    },
    { status: 201 }
  );
}
