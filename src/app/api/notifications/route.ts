import { NextResponse } from "next/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

export async function GET() {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const notifications = db.notifications
      .filter((n) => n.user_id === session.userId)
      .slice(0, 20);
    return NextResponse.json({ notifications });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", session.userId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ notifications: data ?? [] });
}

export async function PATCH(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    for (const n of db.notifications) {
      if (n.user_id === session.userId && (!body.id || n.id === body.id)) {
        n.is_read = true;
      }
    }
    writeDemoDb(db);
    return NextResponse.json({ ok: true });
  }

  const supabase = await createSupabaseServerClient();
  if (body.id) {
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", body.id)
      .eq("user_id", session.userId);
  } else {
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", session.userId)
      .eq("is_read", false);
  }

  return NextResponse.json({ ok: true });
}
