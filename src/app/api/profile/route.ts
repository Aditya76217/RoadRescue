import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

const profileSchema = z.object({
  full_name: z.string().min(2).max(100),
  phone: z.string().min(7).max(20).optional().nullable(),
  city: z.string().max(80).optional().nullable(),
});

export async function GET() {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ profile: session.profile });
}

export async function PATCH(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid profile data", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const idx = db.profiles.findIndex((p) => p.id === session.userId);
    if (idx === -1) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }
    db.profiles[idx] = {
      ...db.profiles[idx],
      full_name: parsed.data.full_name.trim(),
      phone: parsed.data.phone?.trim() || null,
      city: parsed.data.city?.trim() || null,
      updated_at: new Date().toISOString(),
    };
    writeDemoDb(db);
    return NextResponse.json({ profile: db.profiles[idx] });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.full_name.trim(),
      phone: parsed.data.phone?.trim() || null,
      city: parsed.data.city?.trim() || null,
    })
    .eq("id", session.userId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ profile: data });
}
