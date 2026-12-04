import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb } from "@/lib/demo-store";
import { AppNavbar } from "@/components/AppNavbar";
import { SosClient } from "@/components/sos/SosClient";
import type { EmergencyAlert, TrustedContact } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function SosPage() {
  const session = await getCurrentUserProfile();
  let contacts: TrustedContact[] = [];
  let alerts: EmergencyAlert[] = [];

  if (session) {
    if (!isSupabaseConfigured()) {
      const db = readDemoDb();
      contacts = db.trusted_contacts.filter(
        (c) => c.driver_id === session.userId
      );
      alerts = db.emergency_alerts.filter(
        (a) => a.driver_id === session.userId
      );
    } else {
      const supabase = await createSupabaseServerClient();
      const [cRes, aRes] = await Promise.all([
        supabase
          .from("trusted_contacts")
          .select("*")
          .eq("driver_id", session.userId)
          .order("created_at", { ascending: false }),
        supabase
          .from("emergency_alerts")
          .select("*")
          .eq("driver_id", session.userId)
          .order("created_at", { ascending: false })
          .limit(10),
      ]);
      contacts = (cRes.data ?? []) as TrustedContact[];
      alerts = (aRes.data ?? []) as EmergencyAlert[];
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <AppNavbar profile={session?.profile ?? null} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <SosClient
          profile={session?.profile ?? null}
          contacts={contacts}
          initialAlerts={alerts}
        />
      </main>
    </div>
  );
}
