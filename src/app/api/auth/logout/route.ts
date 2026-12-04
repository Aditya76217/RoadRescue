import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DEMO_COOKIE_NAME } from "@/lib/demo-auth";
import { isSupabaseConfigured } from "@/lib/env";

export async function POST(request: Request) {
  const { origin } = new URL(request.url);
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  const res = NextResponse.redirect(`${origin}/login`, { status: 303 });
  res.cookies.delete(DEMO_COOKIE_NAME);
  return res;
}
