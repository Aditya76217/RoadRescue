import { NextResponse } from "next/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    if (body.is_default === true) {
      db.vehicles = db.vehicles.map((v) =>
        v.driver_id === session.userId ? { ...v, is_default: false } : v
      );
    }
    const idx = db.vehicles.findIndex(
      (v) => v.id === id && v.driver_id === session.userId
    );
    if (idx === -1) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }
    db.vehicles[idx] = {
      ...db.vehicles[idx],
      ...(body.is_default !== undefined
        ? { is_default: Boolean(body.is_default) }
        : {}),
      ...(body.color !== undefined ? { color: body.color } : {}),
      updated_at: new Date().toISOString(),
    };
    writeDemoDb(db);
    return NextResponse.json({ vehicle: db.vehicles[idx] });
  }

  const supabase = await createSupabaseServerClient();
  if (body.is_default === true) {
    await supabase
      .from("vehicles")
      .update({ is_default: false })
      .eq("driver_id", session.userId);
  }

  const { data, error } = await supabase
    .from("vehicles")
    .update({
      ...(body.is_default !== undefined ? { is_default: Boolean(body.is_default) } : {}),
      ...(body.color !== undefined ? { color: body.color } : {}),
    })
    .eq("id", id)
    .eq("driver_id", session.userId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ vehicle: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    db.vehicles = db.vehicles.filter(
      (v) => !(v.id === id && v.driver_id === session.userId)
    );
    writeDemoDb(db);
    return NextResponse.json({ deleted: true });
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("vehicles")
    .delete()
    .eq("id", id)
    .eq("driver_id", session.userId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ deleted: true });
}
