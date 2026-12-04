import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { SERVICE_CATEGORIES } from "@/lib/constants";
import { rankEligibleProviders, type ProviderCandidate } from "@/lib/geo/haversine";
import { fetchOsrmRoute } from "@/lib/geo/osrm";
import type {
  Complaint,
  EmergencyAlert,
  Notification,
  Payment,
  Profile,
  ProviderLocation,
  ProviderService,
  RequestAssignment,
  Review,
  ServiceCategory,
  ServiceProvider,
  ServiceRequest,
  TrustedContact,
  Vehicle,
} from "@/types/database";

export interface DemoUserCredential {
  userId: string;
  email: string;
  password: string;
}

export interface DemoDatabase {
  credentials: DemoUserCredential[];
  profiles: Profile[];
  vehicles: Vehicle[];
  service_categories: ServiceCategory[];
  service_providers: ServiceProvider[];
  provider_services: ProviderService[];
  provider_locations: ProviderLocation[];
  service_requests: ServiceRequest[];
  request_assignments: RequestAssignment[];
  trusted_contacts: TrustedContact[];
  emergency_alerts: EmergencyAlert[];
  payments: Payment[];
  reviews: Review[];
  notifications: Notification[];
  complaints: Complaint[];
}

const DEMO_DIR = path.join(process.cwd(), ".demo-data");
const DEMO_FILE = path.join(DEMO_DIR, "roadrescue-demo.json");

const IDS = {
  admin: "10000000-0000-4000-8000-000000000001",
  driver: "10000000-0000-4000-8000-000000000002",
  prov1User: "10000000-0000-4000-8000-000000000003",
  prov2User: "10000000-0000-4000-8000-000000000004",
  pendingUser: "10000000-0000-4000-8000-000000000005",
  prov1: "20000000-0000-4000-8000-000000000001",
  prov2: "20000000-0000-4000-8000-000000000002",
  pendingProv: "20000000-0000-4000-8000-000000000003",
  vehicle1: "30000000-0000-4000-8000-000000000001",
  contact1: "40000000-0000-4000-8000-000000000001",
  req1: "50000000-0000-4000-8000-000000000001",
};

function createInitialDemoDb(): DemoDatabase {
  const now = new Date().toISOString();
  const oneHourAgo = new Date(Date.now() - 3600_000).toISOString();
  const fiftyFiveMinAgo = new Date(Date.now() - 3300_000).toISOString();
  const fortyFiveMinAgo = new Date(Date.now() - 2700_000).toISOString();
  const thirtyMinAgo = new Date(Date.now() - 1800_000).toISOString();

  return {
    credentials: [
      { userId: IDS.admin, email: "admin.demo@roadrescue.local", password: "DemoAdmin!123" },
      { userId: IDS.driver, email: "driver.demo@roadrescue.local", password: "DemoDriver!123" },
      { userId: IDS.prov1User, email: "provider1.demo@roadrescue.local", password: "DemoProvider!123" },
      { userId: IDS.prov2User, email: "provider2.demo@roadrescue.local", password: "DemoProvider!123" },
      { userId: IDS.pendingUser, email: "pending.provider@roadrescue.local", password: "DemoProvider!123" },
    ],
    profiles: [
      {
        id: IDS.admin,
        email: "admin.demo@roadrescue.local",
        full_name: "RoadRescue Ops Admin",
        phone: "+91 98000 00001",
        role: "admin",
        avatar_url: null,
        city: "Pune",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.driver,
        email: "driver.demo@roadrescue.local",
        full_name: "Aarav Mehta (Demo Driver)",
        phone: "+91 98000 00002",
        role: "driver",
        avatar_url: null,
        city: "Pune",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.prov1User,
        email: "provider1.demo@roadrescue.local",
        full_name: "Rajesh Kulkarni",
        phone: "+91 98000 00003",
        role: "provider",
        avatar_url: null,
        city: "Pune",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.prov2User,
        email: "provider2.demo@roadrescue.local",
        full_name: "Vikram Deshmukh",
        phone: "+91 98000 00004",
        role: "provider",
        avatar_url: null,
        city: "Pune",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.pendingUser,
        email: "pending.provider@roadrescue.local",
        full_name: "Suresh Patil",
        phone: "+91 98000 00005",
        role: "provider",
        avatar_url: null,
        city: "Pune",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
    vehicles: [
      {
        id: IDS.vehicle1,
        driver_id: IDS.driver,
        registration_number: "MH12RR2026",
        vehicle_type: "SUV",
        brand: "Tata",
        model: "Harrier",
        fuel_type: "Diesel",
        year: 2024,
        color: "Navy Blue",
        is_default: true,
        created_at: now,
        updated_at: now,
      },
    ],
    service_categories: SERVICE_CATEGORIES.map((c, idx) => ({
      id: `60000000-0000-4000-8000-00000000000${idx + 1}`,
      slug: c.slug,
      name: c.name,
      description: c.description,
      base_price: c.basePrice,
      per_km_rate: c.perKmRate,
      is_active: true,
      created_at: now,
      updated_at: now,
    })),
    service_providers: [
      {
        id: IDS.prov1,
        user_id: IDS.prov1User,
        business_name: "Express Highway Auto Rescue",
        contact_phone: "+91 98000 00003",
        operating_area: "Baner & Wakad, Pune",
        service_radius_km: 30,
        license_number: "MH-PUNE-2026-01",
        verification_status: "verified",
        verification_notes: "Verified demo provider",
        verified_at: now,
        verified_by: IDS.admin,
        is_available: true,
        rating_avg: 4.85,
        total_reviews: 24,
        completed_jobs: 48,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.prov2,
        user_id: IDS.prov2User,
        business_name: "Deccan Towing & Battery Hub",
        contact_phone: "+91 98000 00004",
        operating_area: "Shivajinagar & Kothrud, Pune",
        service_radius_km: 35,
        license_number: "MH-PUNE-2026-02",
        verification_status: "verified",
        verification_notes: "Verified demo provider",
        verified_at: now,
        verified_by: IDS.admin,
        is_available: true,
        rating_avg: 4.92,
        total_reviews: 19,
        completed_jobs: 37,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.pendingProv,
        user_id: IDS.pendingUser,
        business_name: "New Katraj Tyre Works",
        contact_phone: "+91 98000 00005",
        operating_area: "Katraj Bypass, Pune",
        service_radius_km: 20,
        license_number: "MH-PUNE-2026-99",
        verification_status: "pending",
        verification_notes: null,
        verified_at: null,
        verified_by: null,
        is_available: false,
        rating_avg: 5.0,
        total_reviews: 0,
        completed_jobs: 0,
        created_at: now,
        updated_at: now,
      },
    ],
    provider_services: [
      ...["mechanic", "tyre_repair", "battery", "minor_repair"].map((slug) => ({
        id: crypto.randomUUID(),
        provider_id: IDS.prov1,
        category_slug: slug,
        base_fee: 0,
        is_active: true,
        created_at: now,
      })),
      ...["towing", "battery", "fuel_delivery", "mechanic"].map((slug) => ({
        id: crypto.randomUUID(),
        provider_id: IDS.prov2,
        category_slug: slug,
        base_fee: 0,
        is_active: true,
        created_at: now,
      })),
      ...["tyre_repair", "minor_repair"].map((slug) => ({
        id: crypto.randomUUID(),
        provider_id: IDS.pendingProv,
        category_slug: slug,
        base_fee: 0,
        is_active: true,
        created_at: now,
      })),
    ],
    provider_locations: [
      {
        provider_id: IDS.prov1,
        latitude: 18.5679,
        longitude: 73.7712,
        heading: 90,
        speed_kmh: 0,
        is_simulated: true,
        updated_at: now,
      },
      {
        provider_id: IDS.prov2,
        latitude: 18.5308,
        longitude: 73.8475,
        heading: 180,
        speed_kmh: 0,
        is_simulated: true,
        updated_at: now,
      },
    ],
    service_requests: [
      {
        id: IDS.req1,
        driver_id: IDS.driver,
        vehicle_id: IDS.vehicle1,
        assigned_provider_id: IDS.prov1,
        category_slug: "battery",
        problem_description: "Battery drained at Balewadi High Street parking.",
        additional_instructions: "Basement P1 near Pillar B4",
        image_urls: [],
        breakdown_lat: 18.5732,
        breakdown_lng: 73.7795,
        breakdown_address: "Balewadi High Street, Pune",
        status: "completed",
        straight_line_distance_km: 1.06,
        road_distance_km: 1.45,
        estimated_eta_minutes: 6,
        estimated_cost: 428,
        final_cost: 450,
        cancellation_reason: null,
        matched_at: oneHourAgo,
        accepted_at: fiftyFiveMinAgo,
        arrived_at: fortyFiveMinAgo,
        completed_at: thirtyMinAgo,
        created_at: oneHourAgo,
        updated_at: thirtyMinAgo,
      },
    ],
    request_assignments: [
      {
        id: crypto.randomUUID(),
        request_id: IDS.req1,
        provider_id: IDS.prov1,
        status: "accepted",
        haversine_distance_km: 1.06,
        match_score: 1.285,
        attempt_number: 1,
        expires_at: fiftyFiveMinAgo,
        responded_at: fiftyFiveMinAgo,
        rejection_reason: null,
        created_at: oneHourAgo,
        updated_at: fiftyFiveMinAgo,
      },
    ],
    trusted_contacts: [
      {
        id: IDS.contact1,
        driver_id: IDS.driver,
        name: "Neha Mehta",
        phone: "+91 98000 11122",
        relationship: "Spouse",
        email: "neha.demo@roadrescue.local",
        created_at: now,
        updated_at: now,
      },
    ],
    emergency_alerts: [],
    payments: [
      {
        id: crypto.randomUUID(),
        request_id: IDS.req1,
        driver_id: IDS.driver,
        provider_id: IDS.prov1,
        amount: 450,
        currency: "INR",
        method: "cash",
        status: "paid",
        razorpay_order_id: null,
        razorpay_payment_id: null,
        paid_at: thirtyMinAgo,
        created_at: thirtyMinAgo,
        updated_at: thirtyMinAgo,
      },
    ],
    reviews: [
      {
        id: crypto.randomUUID(),
        request_id: IDS.req1,
        driver_id: IDS.driver,
        provider_id: IDS.prov1,
        rating: 5,
        comment: "Quick jump-start within 10 minutes.",
        created_at: thirtyMinAgo,
        updated_at: thirtyMinAgo,
      },
    ],
    notifications: [
      {
        id: crypto.randomUUID(),
        user_id: IDS.driver,
        title: "Welcome to RoadRescue Demo Mode",
        message: "You are signed in to the local Demo Sandbox. All actions persist locally.",
        type: "info",
        related_request_id: null,
        is_read: false,
        created_at: now,
      },
    ],
    complaints: [],
  };
}

export function readDemoDb(): DemoDatabase {
  if (!fs.existsSync(DEMO_DIR)) {
    fs.mkdirSync(DEMO_DIR, { recursive: true });
  }
  if (!fs.existsSync(DEMO_FILE)) {
    const initial = createInitialDemoDb();
    fs.writeFileSync(DEMO_FILE, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
  const raw = fs.readFileSync(DEMO_FILE, "utf8");
  return JSON.parse(raw) as DemoDatabase;
}

export function writeDemoDb(db: DemoDatabase): void {
  if (!fs.existsSync(DEMO_DIR)) {
    fs.mkdirSync(DEMO_DIR, { recursive: true });
  }
  fs.writeFileSync(DEMO_FILE, JSON.stringify(db, null, 2), "utf8");
}

export function resetDemoDb(): DemoDatabase {
  const initial = createInitialDemoDb();
  writeDemoDb(initial);
  return initial;
}

export async function demoDispatchNearestProvider(requestId: string) {
  const db = readDemoDb();
  const req = db.service_requests.find((r) => r.id === requestId);
  if (!req) return { matched: false, reason: "request_not_found" };

  if (
    [
      "provider_accepted",
      "provider_on_the_way",
      "provider_arrived",
      "in_progress",
      "completed",
      "cancelled",
    ].includes(req.status)
  ) {
    return { matched: false, reason: "request_already_active_or_closed" };
  }

  const triedProviderIds = db.request_assignments
    .filter((a) => a.request_id === requestId)
    .map((a) => a.provider_id);

  const activeBusyProviders = new Set(
    db.service_requests
      .filter((r) =>
        [
          "provider_accepted",
          "provider_on_the_way",
          "provider_arrived",
          "in_progress",
        ].includes(r.status)
      )
      .map((r) => r.assigned_provider_id)
      .filter(Boolean) as string[]
  );

  const candidates: ProviderCandidate[] = db.service_providers
    .map((sp) => {
      const loc = db.provider_locations.find((l) => l.provider_id === sp.id);
      if (!loc) return null;
      const cats = db.provider_services
        .filter((s) => s.provider_id === sp.id && s.is_active)
        .map((s) => s.category_slug);
      return {
        providerId: sp.id,
        businessName: sp.business_name,
        latitude: loc.latitude,
        longitude: loc.longitude,
        ratingAvg: Number(sp.rating_avg),
        completedJobs: sp.completed_jobs,
        serviceRadiusKm: Number(sp.service_radius_km),
        verificationStatus: sp.verification_status,
        isAvailable: sp.is_available,
        offeredCategories: cats,
        hasActiveJob: activeBusyProviders.has(sp.id),
      };
    })
    .filter(Boolean) as ProviderCandidate[];

  const ranked = rankEligibleProviders(
    { latitude: req.breakdown_lat, longitude: req.breakdown_lng },
    req.category_slug,
    candidates,
    triedProviderIds
  );

  const best = ranked[0];
  if (!best) {
    req.status = "searching";
    req.assigned_provider_id = null;
    req.updated_at = new Date().toISOString();
    db.notifications.unshift({
      id: crypto.randomUUID(),
      user_id: req.driver_id,
      title: "Searching for nearby providers",
      message:
        "No verified available provider matched within radius. Your request remains active.",
      type: "warning",
      related_request_id: req.id,
      is_read: false,
      created_at: new Date().toISOString(),
    });
    writeDemoDb(db);
    return { matched: false, reason: "no_eligible_provider_found" };
  }

  const now = new Date().toISOString();
  const attemptNumber = triedProviderIds.length + 1;
  const assignmentId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 90_000).toISOString();

  db.request_assignments.unshift({
    id: assignmentId,
    request_id: req.id,
    provider_id: best.providerId,
    status: "offered",
    haversine_distance_km: best.haversineDistanceKm,
    match_score: best.matchScore,
    attempt_number: attemptNumber,
    expires_at: expiresAt,
    responded_at: null,
    rejection_reason: null,
    created_at: now,
    updated_at: now,
  });

  const provLoc = db.provider_locations.find(
    (l) => l.provider_id === best.providerId
  );
  const prov = db.service_providers.find((p) => p.id === best.providerId)!;
  const cat = db.service_categories.find((c) => c.slug === req.category_slug);

  let roadDistanceKm: number | null = null;
  let etaMinutes: number | null = null;

  if (provLoc) {
    const route = await fetchOsrmRoute(
      { latitude: provLoc.latitude, longitude: provLoc.longitude },
      { latitude: req.breakdown_lat, longitude: req.breakdown_lng }
    );
    roadDistanceKm = route.roadDistanceKm;
    etaMinutes = route.etaMinutes;
  }

  const distForPrice = roadDistanceKm ?? best.haversineDistanceKm;
  const estCost = cat
    ? Math.round(Number(cat.base_price) + distForPrice * Number(cat.per_km_rate))
    : req.estimated_cost;

  req.status = "provider_assigned";
  req.assigned_provider_id = best.providerId;
  req.straight_line_distance_km = best.haversineDistanceKm;
  req.road_distance_km = roadDistanceKm;
  req.estimated_eta_minutes = etaMinutes;
  req.estimated_cost = estCost;
  req.matched_at = req.matched_at ?? now;
  req.updated_at = now;

  db.notifications.unshift(
    {
      id: crypto.randomUUID(),
      user_id: prov.user_id,
      title: "New Roadside Assistance Request",
      message: `Breakdown ${best.haversineDistanceKm.toFixed(2)} km away. Review and accept.`,
      type: "info",
      related_request_id: req.id,
      is_read: false,
      created_at: now,
    },
    {
      id: crypto.randomUUID(),
      user_id: req.driver_id,
      title: "Provider Matched",
      message: `${prov.business_name} (${best.haversineDistanceKm.toFixed(2)} km away) assigned.`,
      type: "info",
      related_request_id: req.id,
      is_read: false,
      created_at: now,
    }
  );

  writeDemoDb(db);
  return {
    matched: true,
    assignment_id: assignmentId,
    provider_id: best.providerId,
    business_name: best.businessName,
    haversine_distance_km: best.haversineDistanceKm,
    attempt_number: attemptNumber,
    expires_at: expiresAt,
  };
}
