import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

const locationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  heading: z.number().optional().nullable(),
  speed_kmh: z.number().optional().nullable(),
  is_simulated: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = locationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid GPS coordinates", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const provider = db.service_providers.find(
      (sp) => sp.user_id === session.userId
    );
    if (!provider) {
      return NextResponse.json(
        { error: "Provider profile not found" },
        { status: 404 }
      );
    }

    const loc = {
      provider_id: provider.id,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      heading: parsed.data.heading ?? null,
      speed_kmh: parsed.data.speed_kmh ?? null,
      is_simulated: parsed.data.is_simulated,
      updated_at: new Date().toISOString(),
    };
    const idx = db.provider_locations.findIndex(
      (l) => l.provider_id === provider.id
    );
    if (idx === -1) db.provider_locations.push(loc);
    else db.provider_locations[idx] = loc;
    writeDemoDb(db);

    return NextResponse.json({ location: loc });
  }

  const supabase = await createSupabaseServerClient();
  const { data: provider } = await supabase
    .from("service_providers")
    .select("id")
    .eq("user_id", session.userId)
    .single();

  if (!provider) {
    return NextResponse.json(
      { error: "Provider profile not found" },
      { status: 404 }
    );
  }

  const { data, error } = await supabase
    .from("provider_locations")
    .upsert(
      {
        provider_id: provider.id,
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
        heading: parsed.data.heading ?? null,
        speed_kmh: parsed.data.speed_kmh ?? null,
        is_simulated: parsed.data.is_simulated,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "provider_id" }
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ location: data });
}
