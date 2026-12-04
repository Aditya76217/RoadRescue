import { requireRole } from "@/lib/auth";
import { isDemoModeEnabled, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb } from "@/lib/demo-store";
import { AppNavbar } from "@/components/AppNavbar";
import { ProviderDashboardClient } from "@/components/provider/ProviderDashboardClient";
import type {
  Payment,
  ProviderLocation,
  RequestAssignment,
  Review,
  ServiceCategory,
  ServiceProvider,
  ServiceRequest,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function ProviderDashboardPage() {
  const { userId, profile } = await requireRole(["provider", "admin"]);

  let categories: ServiceCategory[] = [];
  let provider: ServiceProvider | null = null;
  let location: ProviderLocation | null = null;
  let assignments: RequestAssignment[] = [];
  let requests: ServiceRequest[] = [];
  let payments: Payment[] = [];
  let reviews: Review[] = [];

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    categories = db.service_categories.filter((c) => c.is_active);
    const rawProv = db.service_providers.find((sp) => sp.user_id === userId);
    if (rawProv) {
      provider = {
        ...rawProv,
        services: db.provider_services.filter(
          (s) => s.provider_id === rawProv.id
        ),
      };
      location =
        db.provider_locations.find((l) => l.provider_id === rawProv.id) ?? null;
      assignments = db.request_assignments
        .filter((a) => a.provider_id === rawProv.id)
        .map((a) => ({
          ...a,
          request: db.service_requests.find((r) => r.id === a.request_id),
        }));
      requests = db.service_requests
        .filter((r) => r.assigned_provider_id === rawProv.id)
        .map((r) => ({
          ...r,
          driver: db.profiles.find((p) => p.id === r.driver_id),
          vehicle: r.vehicle_id
            ? db.vehicles.find((v) => v.id === r.vehicle_id) ?? null
            : null,
        }));
      payments = db.payments.filter((p) => p.provider_id === rawProv.id);
      reviews = db.reviews
        .filter((r) => r.provider_id === rawProv.id)
        .map((r) => ({
          ...r,
          driver: db.profiles.find((p) => p.id === r.driver_id),
        }));
    }
  } else {
    const supabase = await createSupabaseServerClient();
    const [providerRes, categoriesRes] = await Promise.all([
      supabase
        .from("service_providers")
        .select("*, services:provider_services(*)")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("service_categories")
        .select("*")
        .eq("is_active", true)
        .order("base_price", { ascending: true }),
    ]);

    provider = (providerRes.data as ServiceProvider | null) ?? null;
    categories = (categoriesRes.data ?? []) as ServiceCategory[];

    if (provider) {
      const [locRes, assignRes, reqRes, payRes, revRes] = await Promise.all([
        supabase
          .from("provider_locations")
          .select("*")
          .eq("provider_id", provider.id)
          .maybeSingle(),
        supabase
          .from("request_assignments")
          .select("*, request:service_requests(*)")
          .eq("provider_id", provider.id)
          .order("created_at", { ascending: false })
          .limit(15),
        supabase
          .from("service_requests")
          .select(
            "*, driver:profiles!service_requests_driver_id_fkey(*), vehicle:vehicles(*)"
          )
          .eq("assigned_provider_id", provider.id)
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("payments")
          .select("*")
          .eq("provider_id", provider.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("reviews")
          .select("*, driver:profiles!reviews_driver_id_fkey(full_name)")
          .eq("provider_id", provider.id)
          .order("created_at", { ascending: false })
          .limit(15),
      ]);

      location = (locRes.data as ProviderLocation | null) ?? null;
      assignments = (assignRes.data ?? []) as RequestAssignment[];
      requests = (reqRes.data ?? []) as ServiceRequest[];
      payments = (payRes.data ?? []) as Payment[];
      reviews = (revRes.data ?? []) as Review[];
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <AppNavbar profile={profile} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <ProviderDashboardClient
          profile={profile}
          initialProvider={provider}
          categories={categories}
          initialLocation={location}
          initialAssignments={assignments}
          initialRequests={requests}
          initialPayments={payments}
          initialReviews={reviews}
          demoModeEnabled={isDemoModeEnabled()}
          supabaseReady={isSupabaseConfigured()}
        />
      </main>
    </div>
  );
}
