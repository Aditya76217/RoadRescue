import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb } from "@/lib/demo-store";
import { AppNavbar } from "@/components/AppNavbar";
import { NewRequestClient } from "@/components/driver/NewRequestClient";
import type { ServiceCategory, Vehicle } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function NewRequestPage(props: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await props.searchParams;
  const { userId, profile } = await requireRole(["driver", "admin"]);

  let categories: ServiceCategory[] = [];
  let vehicles: Vehicle[] = [];

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    categories = db.service_categories.filter((c) => c.is_active);
    vehicles = db.vehicles.filter((v) => v.driver_id === userId);
  } else {
    const supabase = await createSupabaseServerClient();
    const [categoriesRes, vehiclesRes] = await Promise.all([
      supabase
        .from("service_categories")
        .select("*")
        .eq("is_active", true)
        .order("base_price", { ascending: true }),
      supabase
        .from("vehicles")
        .select("*")
        .eq("driver_id", userId)
        .order("is_default", { ascending: false }),
    ]);
    categories = (categoriesRes.data ?? []) as ServiceCategory[];
    vehicles = (vehiclesRes.data ?? []) as Vehicle[];
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <AppNavbar profile={profile} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 space-y-5">
        <div className="flex items-center justify-between">
          <Link
            href="/driver"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Driver Hub
          </Link>
        </div>

        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Request Roadside Assistance
          </h1>
          <p className="text-sm text-slate-600">
            Share your breakdown location and issue to match the nearest verified provider.
          </p>
        </div>

        <NewRequestClient
          userId={userId}
          categories={categories}
          vehicles={vehicles}
          initialCategorySlug={category}
          supabaseReady={isSupabaseConfigured()}
        />
      </main>
    </div>
  );
}
