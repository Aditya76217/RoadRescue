import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

const userPatchSchema = z.object({
  is_active: z.boolean(),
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

  if (id === session.userId) {
    return NextResponse.json(
      { error: "Cannot suspend your own admin account." },
      { status: 400 }
    );
  }

  const body = await request.json();
  const parsed = userPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid user update" }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const u = db.profiles.find((p) => p.id === id);
    if (!u) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    u.is_active = parsed.data.is_active;
    u.updated_at = new Date().toISOString();
    writeDemoDb(db);
    return NextResponse.json({ user: u });
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .update({ is_active: parsed.data.is_active })
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ user: data });
}
