import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { DEMO_COOKIE_NAME } from "@/lib/demo-auth";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";
import { isDemoModeEnabled, isSupabaseConfigured } from "@/lib/env";

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  full_name: z.string().min(2).max(100),
  phone: z.string().min(7).max(20),
  city: z.string().min(2).max(80),
  role: z.enum(["driver", "provider"]),
});

export async function POST(request: Request) {
  if (isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Use Supabase client signup when Supabase is configured." },
      { status: 400 }
    );
  }

  if (!isDemoModeEnabled()) {
    return NextResponse.json(
      { error: "Supabase is not configured and Demo Mode is disabled." },
      { status: 503 }
    );
  }

  const body = await request.json();
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please fill out all fields validly (password min 6 chars)." },
      { status: 400 }
    );
  }

  const db = readDemoDb();
  const emailLower = parsed.data.email.trim().toLowerCase();
  if (db.profiles.some((p) => p.email.toLowerCase() === emailLower)) {
    return NextResponse.json(
      { error: "An account with this email already exists in Demo Mode." },
      { status: 409 }
    );
  }

  const userId = crypto.randomUUID();
  const now = new Date().toISOString();

  const newProfile = {
    id: userId,
    email: emailLower,
    full_name: parsed.data.full_name.trim(),
    phone: parsed.data.phone.trim(),
    role: parsed.data.role,
    avatar_url: null,
    city: parsed.data.city.trim(),
    is_active: true,
    created_at: now,
    updated_at: now,
  };

  db.credentials.push({
    userId,
    email: emailLower,
    password: parsed.data.password,
  });
  db.profiles.unshift(newProfile);
  writeDemoDb(db);

  const dest = parsed.data.role === "provider" ? "/provider" : "/driver";
  const res = NextResponse.json({ ok: true, profile: newProfile, redirectTo: dest });
  res.cookies.set(DEMO_COOKIE_NAME, userId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
