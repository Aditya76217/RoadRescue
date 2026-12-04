/**
 * RoadRescue – Idempotent Demo Seed Script
 * Run with: npm run seed:demo
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey || url.includes("your-project-ref")) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Copy .env.example to .env.local first."
  );
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function ensureUser({ email, password, full_name, phone, role, city }) {
  const { data: listData } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  const existing = listData?.users?.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase()
  );

  if (existing) {
    await supabase.from("profiles").upsert({
      id: existing.id,
      email,
      full_name,
      phone,
      role,
      city,
      is_active: true,
    });
    return existing.id;
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name, phone, role, city },
  });

  if (error || !data.user) {
    throw new Error(`Failed creating ${email}: ${error?.message}`);
  }
  return data.user.id;
}

async function main() {
  console.log("Seeding RoadRescue Demo environment...");

  const adminId = await ensureUser({
    email: "admin.demo@roadrescue.local",
    password: "DemoAdmin!123",
    full_name: "RoadRescue Ops Admin",
    phone: "+91 98000 00001",
    role: "admin",
    city: "Pune",
  });

  const driverId = await ensureUser({
    email: "driver.demo@roadrescue.local",
    password: "DemoDriver!123",
    full_name: "Aarav Mehta (Demo Driver)",
    phone: "+91 98000 00002",
    role: "driver",
    city: "Pune",
  });

  const provider1UserId = await ensureUser({
    email: "provider1.demo@roadrescue.local",
    password: "DemoProvider!123",
    full_name: "Rajesh Kulkarni",
    phone: "+91 98000 00003",
    role: "provider",
    city: "Pune",
  });

  const provider2UserId = await ensureUser({
    email: "provider2.demo@roadrescue.local",
    password: "DemoProvider!123",
    full_name: "Vikram Deshmukh",
    phone: "+91 98000 00004",
    role: "provider",
    city: "Pune",
  });

  const pendingUserId = await ensureUser({
    email: "pending.provider@roadrescue.local",
    password: "DemoProvider!123",
    full_name: "Suresh Patil",
    phone: "+91 98000 00005",
    role: "provider",
    city: "Pune",
  });

  // Seed driver vehicles
  const { data: vehicle } = await supabase
    .from("vehicles")
    .upsert(
      {
        driver_id: driverId,
        registration_number: "MH12RR2026",
        vehicle_type: "SUV",
        brand: "Tata",
        model: "Harrier",
        fuel_type: "Diesel",
        year: 2024,
        color: "Navy Blue",
        is_default: true,
      },
      { onConflict: "driver_id,registration_number" }
    )
    .select("*")
    .single();

  // Seed trusted contacts
  const { count: contactCount } = await supabase
    .from("trusted_contacts")
    .select("id", { count: "exact", head: true })
    .eq("driver_id", driverId);

  if (!contactCount) {
    await supabase.from("trusted_contacts").insert([
      {
        driver_id: driverId,
        name: "Neha Mehta",
        phone: "+91 98000 11122",
        relationship: "Spouse",
        email: "neha.demo@roadrescue.local",
      },
    ]);
  }

  // Seed verified & pending providers
  const { data: prov1 } = await supabase
    .from("service_providers")
    .upsert(
      {
        user_id: provider1UserId,
        business_name: "Express Highway Auto Rescue",
        contact_phone: "+91 98000 00003",
        operating_area: "Baner & Wakad, Pune",
        service_radius_km: 30,
        license_number: "MH-PUNE-2026-01",
        verification_status: "verified",
        verified_by: adminId,
        verified_at: new Date().toISOString(),
        is_available: true,
        rating_avg: 4.85,
        total_reviews: 24,
        completed_jobs: 48,
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();

  const { data: prov2 } = await supabase
    .from("service_providers")
    .upsert(
      {
        user_id: provider2UserId,
        business_name: "Deccan Towing & Battery Hub",
        contact_phone: "+91 98000 00004",
        operating_area: "Shivajinagar & Kothrud, Pune",
        service_radius_km: 35,
        license_number: "MH-PUNE-2026-02",
        verification_status: "verified",
        verified_by: adminId,
        verified_at: new Date().toISOString(),
        is_available: true,
        rating_avg: 4.92,
        total_reviews: 19,
        completed_jobs: 37,
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();

  await supabase.from("service_providers").upsert(
    {
      user_id: pendingUserId,
      business_name: "New Katraj Tyre Works",
      contact_phone: "+91 98000 00005",
      operating_area: "Katraj Bypass, Pune",
      service_radius_km: 20,
      license_number: "MH-PUNE-2026-99",
      verification_status: "pending",
      is_available: false,
    },
    { onConflict: "user_id" }
  );

  // Provider services & simulated demo locations
  for (const [prov, lat, lng, cats] of [
    [prov1, 18.5679, 73.7712, ["mechanic", "tyre_repair", "battery", "minor_repair"]],
    [prov2, 18.5308, 73.8475, ["towing", "battery", "fuel_delivery", "mechanic"]],
  ]) {
    if (!prov) continue;
    await supabase.from("provider_services").delete().eq("provider_id", prov.id);
    await supabase.from("provider_services").insert(
      cats.map((slug) => ({
        provider_id: prov.id,
        category_slug: slug,
        is_active: true,
      }))
    );

    await supabase.from("provider_locations").upsert(
      {
        provider_id: prov.id,
        latitude: lat,
        longitude: lng,
        is_simulated: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "provider_id" }
    );
  }

  // Seed one completed sample request if driver has none
  const { count: reqCount } = await supabase
    .from("service_requests")
    .select("id", { count: "exact", head: true })
    .eq("driver_id", driverId);

  if (!reqCount && prov1 && vehicle) {
    const now = Date.now();
    const { data: sampleReq } = await supabase
      .from("service_requests")
      .insert({
        driver_id: driverId,
        vehicle_id: vehicle.id,
        assigned_provider_id: prov1.id,
        category_slug: "battery",
        problem_description: "Battery drained at Balewadi High Street parking.",
        breakdown_lat: 18.5732,
        breakdown_lng: 73.7795,
        breakdown_address: "Balewadi High Street, Pune",
        status: "completed",
        straight_line_distance_km: 1.06,
        road_distance_km: 1.45,
        estimated_eta_minutes: 6,
        estimated_cost: 428,
        final_cost: 450,
        matched_at: new Date(now - 3600000).toISOString(),
        accepted_at: new Date(now - 3480000).toISOString(),
        arrived_at: new Date(now - 3000000).toISOString(),
        completed_at: new Date(now - 2400000).toISOString(),
      })
      .select("*")
      .single();

    if (sampleReq) {
      await supabase.from("payments").insert({
        request_id: sampleReq.id,
        driver_id: driverId,
        provider_id: prov1.id,
        amount: 450,
        currency: "INR",
        method: "cash",
        status: "paid",
        paid_at: new Date(now - 2350000).toISOString(),
      });
      await supabase.from("reviews").insert({
        request_id: sampleReq.id,
        driver_id: driverId,
        provider_id: prov1.id,
        rating: 5,
        comment: "Quick jump-start within 8 minutes.",
      });
    }
  }

  console.log("Demo seed completed successfully.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
