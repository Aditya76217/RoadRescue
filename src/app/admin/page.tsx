import { requireRole } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readDemoDb } from "@/lib/demo-store";
import { AppNavbar } from "@/components/AppNavbar";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import type {
  Complaint,
  EmergencyAlert,
  Payment,
  Profile,
  ServiceCategory,
  ServiceProvider,
  ServiceRequest,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const { profile } = await requireRole(["admin"]);

  let profiles: Profile[] = [];
  let providers: ServiceProvider[] = [];
  let requests: ServiceRequest[] = [];
  let categories: ServiceCategory[] = [];
  let payments: Payment[] = [];
  let complaints: Complaint[] = [];
  let emergencyAlerts: EmergencyAlert[] = [];

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    profiles = db.profiles;
    providers = db.service_providers.map((sp) => ({
      ...sp,
      services: db.provider_services.filter((s) => s.provider_id === sp.id),
    }));
    requests = db.service_requests.map((r) => ({
      ...r,
      driver: db.profiles.find((p) => p.id === r.driver_id),
      provider: r.assigned_provider_id
        ? db.service_providers.find((sp) => sp.id === r.assigned_provider_id) ??
          null
        : null,
    }));
    categories = db.service_categories;
    payments = db.payments;
    complaints = db.complaints.map((c) => ({
      ...c,
      reporter: db.profiles.find((p) => p.id === c.reporter_id),
    }));
    emergencyAlerts = db.emergency_alerts.map((a) => ({
      ...a,
      driver: db.profiles.find((p) => p.id === a.driver_id),
    }));
  } else {
    const admin = createSupabaseAdminClient();
    const [
      profilesRes,
      providersRes,
      requestsRes,
      categoriesRes,
      paymentsRes,
      complaintsRes,
      alertsRes,
    ] = await Promise.all([
      admin.from("profiles").select("*").order("created_at", { ascending: false }),
      admin
        .from("service_providers")
        .select("*, services:provider_services(*)")
        .order("created_at", { ascending: false }),
      admin
        .from("service_requests")
        .select(
          "*, driver:profiles!service_requests_driver_id_fkey(full_name, phone), provider:service_providers(business_name)"
        )
        .order("created_at", { ascending: false })
        .limit(100),
      admin
        .from("service_categories")
        .select("*")
        .order("base_price", { ascending: true }),
      admin.from("payments").select("*").order("created_at", { ascending: false }),
      admin
        .from("complaints")
        .select("*, reporter:profiles!complaints_reporter_id_fkey(full_name)")
        .order("created_at", { ascending: false }),
      admin
        .from("emergency_alerts")
        .select("*, driver:profiles!emergency_alerts_driver_id_fkey(full_name)")
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    profiles = (profilesRes.data ?? []) as Profile[];
    providers = (providersRes.data ?? []) as ServiceProvider[];
    requests = (requestsRes.data ?? []) as ServiceRequest[];
    categories = (categoriesRes.data ?? []) as ServiceCategory[];
    payments = (paymentsRes.data ?? []) as Payment[];
    complaints = (complaintsRes.data ?? []) as Complaint[];
    emergencyAlerts = (alertsRes.data ?? []) as EmergencyAlert[];
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <AppNavbar profile={profile} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <AdminDashboardClient
          profiles={profiles}
          providers={providers}
          requests={requests}
          categories={categories}
          payments={payments}
          complaints={complaints}
          emergencyAlerts={emergencyAlerts}
        />
      </main>
    </div>
  );
}
