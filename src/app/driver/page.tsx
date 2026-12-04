import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb } from "@/lib/demo-store";
import { AppNavbar } from "@/components/AppNavbar";
import { DriverOverviewClient } from "@/components/driver/DriverOverviewClient";
import type { ServiceCategory, ServiceRequest, Vehicle } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function DriverDashboardPage() {
  const { userId, profile } = await requireRole(["driver", "admin"]);

  let vehicles: Vehicle[] = [];
  let categories: ServiceCategory[] = [];
  let requests: ServiceRequest[] = [];
  let trustedContactsCount = 0;

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    vehicles = db.vehicles.filter((v) => v.driver_id === userId);
    categories = db.service_categories.filter((c) => c.is_active);
    requests = db.service_requests.filter((r) => r.driver_id === userId);
    trustedContactsCount = db.trusted_contacts.filter(
      (c) => c.driver_id === userId
    ).length;
  } else {
    const supabase = await createSupabaseServerClient();
    const [vehiclesRes, categoriesRes, requestsRes, contactsRes] =
      await Promise.all([
        supabase
          .from("vehicles")
          .select("*")
          .eq("driver_id", userId)
          .order("is_default", { ascending: false }),
        supabase
          .from("service_categories")
          .select("*")
          .eq("is_active", true)
          .order("base_price", { ascending: true }),
        supabase
          .from("service_requests")
          .select("*")
          .eq("driver_id", userId)
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("trusted_contacts")
          .select("id", { count: "exact", head: true })
          .eq("driver_id", userId),
      ]);

    vehicles = (vehiclesRes.data ?? []) as Vehicle[];
    categories = (categoriesRes.data ?? []) as ServiceCategory[];
    requests = (requestsRes.data ?? []) as ServiceRequest[];
    trustedContactsCount = contactsRes.count ?? 0;
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <AppNavbar
        profile={profile}
        rightSlot={
          <Link
            href="/driver/vehicles"
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            Vehicles & Contacts
          </Link>
        }
      />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <DriverOverviewClient
          profile={profile}
          vehicles={vehicles}
          categories={categories}
          requests={requests}
          trustedContactsCount={trustedContactsCount}
        />
      </main>
    </div>
  );
}
