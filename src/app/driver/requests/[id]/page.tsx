import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { isRazorpayConfigured, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb } from "@/lib/demo-store";
import { LOCATION_SHARING_STATUSES } from "@/lib/constants";
import { AppNavbar } from "@/components/AppNavbar";
import { RequestTrackerClient } from "@/components/driver/RequestTrackerClient";
import type {
  Payment,
  ProviderLocation,
  Review,
  ServiceRequest,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function RequestDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const { userId, profile } = await requireRole(["driver", "admin"]);

  let typedReq: ServiceRequest | null = null;
  let provLoc: ProviderLocation | null = null;
  let payment: Payment | null = null;
  let review: Review | null = null;

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const raw = db.service_requests.find((r) => r.id === id);
    if (!raw || (profile.role !== "admin" && raw.driver_id !== userId)) {
      notFound();
    }
    const vehicle = raw.vehicle_id
      ? db.vehicles.find((v) => v.id === raw.vehicle_id) ?? null
      : null;
    const provider = raw.assigned_provider_id
      ? db.service_providers.find((p) => p.id === raw.assigned_provider_id) ??
        null
      : null;
    typedReq = { ...raw, vehicle, provider };

    const canShareLoc =
      Boolean(typedReq.assigned_provider_id) &&
      LOCATION_SHARING_STATUSES.includes(typedReq.status);

    provLoc =
      canShareLoc && typedReq.assigned_provider_id
        ? db.provider_locations.find(
            (l) => l.provider_id === typedReq!.assigned_provider_id
          ) ?? null
        : null;
    payment = db.payments.find((p) => p.request_id === id) ?? null;
    review = db.reviews.find((r) => r.request_id === id) ?? null;
  } else {
    const supabase = await createSupabaseServerClient();
    const { data: reqRow } = await supabase
      .from("service_requests")
      .select("*, vehicle:vehicles(*), provider:service_providers(*)")
      .eq("id", id)
      .single();

    if (!reqRow || (profile.role !== "admin" && reqRow.driver_id !== userId)) {
      notFound();
    }

    typedReq = reqRow as ServiceRequest;
    const canShareLoc =
      Boolean(typedReq.assigned_provider_id) &&
      LOCATION_SHARING_STATUSES.includes(typedReq.status);

    const [locRes, payRes, revRes] = await Promise.all([
      canShareLoc && typedReq.assigned_provider_id
        ? supabase
            .from("provider_locations")
            .select("*")
            .eq("provider_id", typedReq.assigned_provider_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from("payments").select("*").eq("request_id", id).maybeSingle(),
      supabase.from("reviews").select("*").eq("request_id", id).maybeSingle(),
    ]);

    provLoc = (locRes.data as ProviderLocation | null) ?? null;
    payment = (payRes.data as Payment | null) ?? null;
    review = (revRes.data as Review | null) ?? null;
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <AppNavbar profile={profile} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 space-y-5">
        <Link
          href="/driver"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Driver Hub
        </Link>

        <RequestTrackerClient
          request={typedReq}
          initialProviderLocation={provLoc}
          initialPayment={payment}
          initialReview={review}
          razorpayConfigured={isRazorpayConfigured()}
          supabaseReady={isSupabaseConfigured()}
        />
      </main>
    </div>
  );
}
