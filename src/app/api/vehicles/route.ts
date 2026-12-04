import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

const vehicleSchema = z.object({
  registration_number: z.string().min(3).max(24),
  vehicle_type: z.string().min(2).max(40),
  brand: z.string().min(1).max(60),
  model: z.string().min(1).max(60),
  fuel_type: z.string().min(2).max(30),
  year: z.coerce.number().int().min(1950).max(2100).optional().nullable(),
  color: z.string().max(40).optional().nullable(),
  is_default: z.boolean().optional(),
});

export async function GET() {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const vehicles = db.vehicles
      .filter((v) => v.driver_id === session.userId)
      .sort((a, b) => Number(b.is_default) - Number(a.is_default));
    return NextResponse.json({ vehicles });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("vehicles")
    .select("*")
    .eq("driver_id", session.userId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ vehicles: data ?? [] });
}

export async function POST(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = vehicleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid vehicle details", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const reg = parsed.data.registration_number.trim().toUpperCase();

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    if (
      db.vehicles.some(
        (v) =>
          v.driver_id === session.userId && v.registration_number === reg
      )
    ) {
      return NextResponse.json(
        { error: `Vehicle ${reg} is already registered.` },
        { status: 409 }
      );
    }

    if (parsed.data.is_default) {
      db.vehicles = db.vehicles.map((v) =>
        v.driver_id === session.userId ? { ...v, is_default: false } : v
      );
    }

    const now = new Date().toISOString();
    const vehicle = {
      id: crypto.randomUUID(),
      driver_id: session.userId,
      registration_number: reg,
      vehicle_type: parsed.data.vehicle_type,
      brand: parsed.data.brand.trim(),
      model: parsed.data.model.trim(),
      fuel_type: parsed.data.fuel_type,
      year: parsed.data.year ?? null,
      color: parsed.data.color?.trim() || null,
      is_default: parsed.data.is_default ?? false,
      created_at: now,
      updated_at: now,
    };
    db.vehicles.unshift(vehicle);
    writeDemoDb(db);
    return NextResponse.json({ vehicle }, { status: 201 });
  }

  const supabase = await createSupabaseServerClient();
  if (parsed.data.is_default) {
    await supabase
      .from("vehicles")
      .update({ is_default: false })
      .eq("driver_id", session.userId);
  }

  const { data, error } = await supabase
    .from("vehicles")
    .insert({
      driver_id: session.userId,
      registration_number: reg,
      vehicle_type: parsed.data.vehicle_type,
      brand: parsed.data.brand.trim(),
      model: parsed.data.model.trim(),
      fuel_type: parsed.data.fuel_type,
      year: parsed.data.year ?? null,
      color: parsed.data.color?.trim() || null,
      is_default: parsed.data.is_default ?? false,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ vehicle: data }, { status: 201 });
}
