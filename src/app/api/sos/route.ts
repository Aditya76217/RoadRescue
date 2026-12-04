import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendEmergencySmsToContacts } from "@/lib/notifications/sms";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

const sosSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  address_hint: z.string().max(250).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  request_id: z.string().uuid().optional().nullable(),
});

export async function POST(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json(
      { error: "Sign in to persist an SOS record and notify your saved contacts." },
      { status: 401 }
    );
  }

  const body = await request.json();
  const parsed = sosSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Valid GPS coordinates are required for SOS." },
      { status: 400 }
    );
  }

  const mapUrl = `https://www.openstreetmap.org/?mlat=${parsed.data.latitude}&mlon=${parsed.data.longitude}#map=16/${parsed.data.latitude}/${parsed.data.longitude}`;

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const contacts = db.trusted_contacts.filter(
      (c) => c.driver_id === session.userId
    );
    const admins = db.profiles.filter((p) => p.role === "admin");
    const now = new Date().toISOString();

    const alert = {
      id: crypto.randomUUID(),
      driver_id: session.userId,
      request_id: parsed.data.request_id ?? null,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      address_hint: parsed.data.address_hint?.trim() || null,
      notes: parsed.data.notes?.trim() || null,
      notified_contact_ids: contacts.map((c) => c.id),
      status: "active" as const,
      resolved_at: null,
      created_at: now,
      updated_at: now,
    };
    db.emergency_alerts.unshift(alert);

    db.notifications.unshift(
      {
        id: crypto.randomUUID(),
        user_id: session.userId,
        title: "SOS Emergency Alert Recorded",
        message: `Emergency coordinates (${parsed.data.latitude.toFixed(5)}, ${parsed.data.longitude.toFixed(5)}) logged. Call 112 or NHAI 1033 directly if you need immediate response.`,
        type: "emergency",
        related_request_id: parsed.data.request_id ?? null,
        is_read: false,
        created_at: now,
      },
      ...admins.map((a) => ({
        id: crypto.randomUUID(),
        user_id: a.id,
        title: `SOS ALERT: ${session.profile.full_name}`,
        message: `Driver triggered SOS at ${parsed.data.latitude.toFixed(5)}, ${parsed.data.longitude.toFixed(5)}.`,
        type: "emergency" as const,
        related_request_id: parsed.data.request_id ?? null,
        is_read: false,
        created_at: now,
      }))
    );

    writeDemoDb(db);

    const contactPhones = contacts.map((c) => c.phone).filter(Boolean);
    const smsText = `SOS ALERT from ${session.profile.full_name} via RoadRescue! Location: ${parsed.data.latitude.toFixed(5)}, ${parsed.data.longitude.toFixed(5)} (${mapUrl}).`;
    const smsResult = await sendEmergencySmsToContacts(contactPhones, smsText);

    return NextResponse.json(
      { alert, contacts, sms: smsResult },
      { status: 201 }
    );
  }

  const admin = createSupabaseAdminClient();
  const [profileRes, contactsRes, adminsRes] = await Promise.all([
    admin.from("profiles").select("full_name, phone").eq("id", session.userId).single(),
    admin.from("trusted_contacts").select("*").eq("driver_id", session.userId),
    admin.from("profiles").select("id").eq("role", "admin"),
  ]);

  const contacts = contactsRes.data ?? [];
  const contactIds = contacts.map((c) => c.id);
  const contactPhones = contacts.map((c) => c.phone).filter(Boolean);

  const { data: alert, error } = await admin
    .from("emergency_alerts")
    .insert({
      driver_id: session.userId,
      request_id: parsed.data.request_id ?? null,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      address_hint: parsed.data.address_hint?.trim() || null,
      notes: parsed.data.notes?.trim() || null,
      notified_contact_ids: contactIds,
      status: "active",
    })
    .select("*")
    .single();

  if (error || !alert) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create SOS alert" },
      { status: 400 }
    );
  }

  const driverName = profileRes.data?.full_name ?? "Driver";
  const notifRows = [
    {
      user_id: session.userId,
      title: "SOS Emergency Alert Recorded",
      message: `Emergency coordinates (${parsed.data.latitude.toFixed(5)}, ${parsed.data.longitude.toFixed(5)}) logged. Call 112 or NHAI 1033 directly if you need immediate response.`,
      type: "emergency",
      related_request_id: parsed.data.request_id ?? null,
    },
    ...(adminsRes.data ?? []).map((a) => ({
      user_id: a.id,
      title: `SOS ALERT: ${driverName}`,
      message: `Driver triggered SOS at ${parsed.data.latitude.toFixed(5)}, ${parsed.data.longitude.toFixed(5)}.`,
      type: "emergency",
      related_request_id: parsed.data.request_id ?? null,
    })),
  ];

  await admin.from("notifications").insert(notifRows);

  const smsText = `SOS ALERT from ${driverName} via RoadRescue! Location: ${parsed.data.latitude.toFixed(5)}, ${parsed.data.longitude.toFixed(5)} (${mapUrl}).`;
  const smsResult = await sendEmergencySmsToContacts(contactPhones, smsText);

  return NextResponse.json(
    {
      alert,
      contacts,
      sms: smsResult,
    },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const alertId = body?.alert_id;
  if (!alertId) {
    return NextResponse.json({ error: "alert_id is required" }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const alert = db.emergency_alerts.find(
      (a) =>
        a.id === alertId &&
        (a.driver_id === session.userId || session.profile.role === "admin")
    );
    if (!alert) {
      return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    }
    const now = new Date().toISOString();
    alert.status = "resolved";
    alert.resolved_at = now;
    alert.updated_at = now;
    writeDemoDb(db);
    return NextResponse.json({ alert });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("emergency_alerts")
    .update({ status: "resolved", resolved_at: new Date().toISOString() })
    .eq("id", alertId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ alert: data });
}
