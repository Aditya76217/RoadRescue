import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

const categorySchema = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().min(2).max(50).optional(),
  name: z.string().min(2).max(100),
  description: z.string().max(400).optional().nullable(),
  base_price: z.coerce.number().min(0),
  per_km_rate: z.coerce.number().min(0),
  is_active: z.boolean().optional().default(true),
});

export async function POST(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session || session.profile.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = categorySchema.safeParse(body);
  if (!parsed.success || !parsed.data.slug) {
    return NextResponse.json({ error: "Invalid category payload" }, { status: 400 });
  }

  const slug = parsed.data.slug.trim().toLowerCase().replace(/\s+/g, "_");

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    if (db.service_categories.some((c) => c.slug === slug)) {
      return NextResponse.json(
        { error: `Category '${slug}' already exists.` },
        { status: 409 }
      );
    }
    const now = new Date().toISOString();
    const cat = {
      id: crypto.randomUUID(),
      slug,
      name: parsed.data.name.trim(),
      description: parsed.data.description?.trim() || null,
      base_price: parsed.data.base_price,
      per_km_rate: parsed.data.per_km_rate,
      is_active: parsed.data.is_active,
      created_at: now,
      updated_at: now,
    };
    db.service_categories.push(cat);
    writeDemoDb(db);
    return NextResponse.json({ category: cat }, { status: 201 });
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("service_categories")
    .insert({
      slug,
      name: parsed.data.name.trim(),
      description: parsed.data.description?.trim() || null,
      base_price: parsed.data.base_price,
      per_km_rate: parsed.data.per_km_rate,
      is_active: parsed.data.is_active,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ category: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session || session.profile.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = categorySchema.safeParse(body);
  if (!parsed.success || !parsed.data.id) {
    return NextResponse.json({ error: "Invalid category update" }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const cat = db.service_categories.find((c) => c.id === parsed.data.id);
    if (!cat) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }
    cat.name = parsed.data.name.trim();
    cat.description = parsed.data.description?.trim() || null;
    cat.base_price = parsed.data.base_price;
    cat.per_km_rate = parsed.data.per_km_rate;
    cat.is_active = parsed.data.is_active;
    cat.updated_at = new Date().toISOString();
    writeDemoDb(db);
    return NextResponse.json({ category: cat });
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("service_categories")
    .update({
      name: parsed.data.name.trim(),
      description: parsed.data.description?.trim() || null,
      base_price: parsed.data.base_price,
      per_km_rate: parsed.data.per_km_rate,
      is_active: parsed.data.is_active,
    })
    .eq("id", parsed.data.id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ category: data });
}
