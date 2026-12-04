import { NextResponse } from "next/server";
import { DEMO_COOKIE_NAME } from "@/lib/demo-auth";
import { readDemoDb, resetDemoDb } from "@/lib/demo-store";
import { isDemoModeEnabled } from "@/lib/env";

export async function POST(request: Request) {
  if (!isDemoModeEnabled()) {
    return NextResponse.json({ error: "Demo mode is disabled." }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));

  if (body.action === "reset") {
    resetDemoDb();
    return NextResponse.json({ ok: true, message: "Demo database reset." });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  const db = readDemoDb();
  const cred = db.credentials.find(
    (c) => c.email.toLowerCase() === email && c.password === password
  );

  if (!cred) {
    return NextResponse.json(
      { error: "Invalid demo email or password." },
      { status: 401 }
    );
  }

  const profile = db.profiles.find((p) => p.id === cred.userId);
  if (!profile) {
    return NextResponse.json({ error: "Profile not found." }, { status: 404 });
  }
  if (!profile.is_active) {
    return NextResponse.json(
      { error: "This account has been suspended by an administrator." },
      { status: 403 }
    );
  }

  const dest =
    profile.role === "admin"
      ? "/admin"
      : profile.role === "provider"
      ? "/provider"
      : "/driver";

  const res = NextResponse.json({ ok: true, profile, redirectTo: dest });
  res.cookies.set(DEMO_COOKIE_NAME, profile.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
