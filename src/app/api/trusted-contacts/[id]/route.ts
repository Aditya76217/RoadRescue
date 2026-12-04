import { NextResponse } from "next/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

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
    db.trusted_contacts = db.trusted_contacts.filter(
      (c) => !(c.id === id && c.driver_id === session.userId)
    );
    writeDemoDb(db);
    return NextResponse.json({ deleted: true });
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("trusted_contacts")
    .delete()
    .eq("id", id)
    .eq("driver_id", session.userId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ deleted: true });
}
