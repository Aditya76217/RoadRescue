import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

const providerSetupSchema = z.object({
  business_name: z.string().min(2).max(120),
  contact_phone: z.string().min(7).max(20),
  operating_area: z.string().min(2).max(120),
  service_radius_km: z.coerce.number().min(1).max(200),
  license_number: z.string().max(60).optional().nullable(),
  categories: z.array(z.string()).min(1, "Select at least one service category"),
});

export async function POST(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = providerSetupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid provider details", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const now = new Date().toISOString();
    let provider = db.service_providers.find(
      (sp) => sp.user_id === session.userId
    );

    if (provider) {
      provider.business_name = parsed.data.business_name.trim();
      provider.contact_phone = parsed.data.contact_phone.trim();
      provider.operating_area = parsed.data.operating_area.trim();
      provider.service_radius_km = parsed.data.service_radius_km;
      provider.license_number = parsed.data.license_number?.trim() || null;
      provider.updated_at = now;
    } else {
      provider = {
        id: crypto.randomUUID(),
        user_id: session.userId,
        business_name: parsed.data.business_name.trim(),
        contact_phone: parsed.data.contact_phone.trim(),
        operating_area: parsed.data.operating_area.trim(),
        service_radius_km: parsed.data.service_radius_km,
        license_number: parsed.data.license_number?.trim() || null,
        verification_status: "pending",
        verification_notes: null,
        verified_at: null,
        verified_by: null,
        is_available: false,
        rating_avg: 5.0,
        total_reviews: 0,
        completed_jobs: 0,
        created_at: now,
        updated_at: now,
      };
      db.service_providers.unshift(provider);
    }

    db.provider_services = db.provider_services.filter(
      (s) => s.provider_id !== provider!.id
    );
    const newServices = parsed.data.categories.map((slug) => ({
      id: crypto.randomUUID(),
      provider_id: provider!.id,
      category_slug: slug,
      base_fee: 0,
      is_active: true,
      created_at: now,
    }));
    db.provider_services.push(...newServices);
    writeDemoDb(db);

    return NextResponse.json({
      provider: { ...provider, services: newServices },
    });
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("service_providers")
    .select("id")
    .eq("user_id", session.userId)
    .maybeSingle();

  let providerId: string;
  if (existing) {
    const { data, error } = await supabase
      .from("service_providers")
      .update({
        business_name: parsed.data.business_name.trim(),
        contact_phone: parsed.data.contact_phone.trim(),
        operating_area: parsed.data.operating_area.trim(),
        service_radius_km: parsed.data.service_radius_km,
        license_number: parsed.data.license_number?.trim() || null,
      })
      .eq("id", existing.id)
      .select("id")
      .single();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    providerId = data.id;
  } else {
    const { data, error } = await supabase
      .from("service_providers")
      .insert({
        user_id: session.userId,
        business_name: parsed.data.business_name.trim(),
        contact_phone: parsed.data.contact_phone.trim(),
        operating_area: parsed.data.operating_area.trim(),
        service_radius_km: parsed.data.service_radius_km,
        license_number: parsed.data.license_number?.trim() || null,
        verification_status: "pending",
        is_available: false,
      })
      .select("id")
      .single();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    providerId = data.id;
  }

  await supabase
    .from("provider_services")
    .delete()
    .eq("provider_id", providerId);

  const serviceRows = parsed.data.categories.map((slug) => ({
    provider_id: providerId,
    category_slug: slug,
    is_active: true,
  }));

  const { error: svcErr } = await supabase
    .from("provider_services")
    .insert(serviceRows);

  if (svcErr) {
    return NextResponse.json({ error: svcErr.message }, { status: 400 });
  }

  const { data: fullProvider } = await supabase
    .from("service_providers")
    .select("*, services:provider_services(*)")
    .eq("id", providerId)
    .single();

  return NextResponse.json({ provider: fullProvider });
}

export async function PATCH(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const provider = db.service_providers.find(
      (sp) => sp.user_id === session.userId
    );
    if (!provider) {
      return NextResponse.json(
        { error: "Complete provider onboarding first." },
        { status: 404 }
      );
    }
    if (
      body.is_available === true &&
      provider.verification_status !== "verified"
    ) {
      return NextResponse.json(
        {
          error:
            "Only admin-verified providers can go online to receive customer requests.",
        },
        { status: 403 }
      );
    }
    provider.is_available = Boolean(body.is_available);
    provider.updated_at = new Date().toISOString();
    writeDemoDb(db);
    return NextResponse.json({ provider });
  }

  const supabase = await createSupabaseServerClient();
  const { data: provider } = await supabase
    .from("service_providers")
    .select("*")
    .eq("user_id", session.userId)
    .single();

  if (!provider) {
    return NextResponse.json(
      { error: "Complete provider onboarding first." },
      { status: 404 }
    );
  }

  if (body.is_available === true && provider.verification_status !== "verified") {
    return NextResponse.json(
      {
        error:
          "Only admin-verified providers can go online to receive customer requests.",
      },
      { status: 403 }
    );
  }

  const { data, error } = await supabase
    .from("service_providers")
    .update({
      is_available: Boolean(body.is_available),
    })
    .eq("id", provider.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ provider: data });
}
