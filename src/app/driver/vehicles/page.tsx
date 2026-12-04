import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb } from "@/lib/demo-store";
import { AppNavbar } from "@/components/AppNavbar";
import { VehiclesAndContactsClient } from "@/components/driver/VehiclesAndContactsClient";
import type { TrustedContact, Vehicle } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function DriverVehiclesPage() {
  const { userId, profile } = await requireRole(["driver", "admin"]);

  let vehicles: Vehicle[] = [];
  let contacts: TrustedContact[] = [];

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    vehicles = db.vehicles.filter((v) => v.driver_id === userId);
    contacts = db.trusted_contacts.filter((c) => c.driver_id === userId);
  } else {
    const supabase = await createSupabaseServerClient();
    const [vehiclesRes, contactsRes] = await Promise.all([
      supabase
        .from("vehicles")
        .select("*")
        .eq("driver_id", userId)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("trusted_contacts")
        .select("*")
        .eq("driver_id", userId)
        .order("created_at", { ascending: false }),
    ]);
    vehicles = (vehiclesRes.data ?? []) as Vehicle[];
    contacts = (contactsRes.data ?? []) as TrustedContact[];
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <AppNavbar profile={profile} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 space-y-5">
        <div className="flex items-center justify-between">
          <Link
            href="/driver"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Driver Hub
          </Link>
        </div>

        <VehiclesAndContactsClient
          initialProfile={profile}
          initialVehicles={vehicles}
          initialContacts={contacts}
        />
      </main>
    </div>
  );
}
