"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  Wrench,
  Truck,
  CircleDot,
  BatteryCharging,
  Fuel,
  Settings2,
  ShieldAlert,
  Car,
  ArrowRight,
  Clock,
  MapPin,
  CheckCircle2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ACTIVE_REQUEST_STATUSES } from "@/lib/constants";
import { formatCurrencyINR, formatDateTime, formatDistanceKm } from "@/lib/utils";
import type { Profile, ServiceCategory, ServiceRequest, Vehicle } from "@/types/database";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  mechanic: Wrench,
  towing: Truck,
  tyre_repair: CircleDot,
  battery: BatteryCharging,
  fuel_delivery: Fuel,
  minor_repair: Settings2,
};

const STATUS_BADGE: Record<string, "default" | "success" | "warning" | "danger" | "neutral"> = {
  created: "neutral",
  searching: "warning",
  provider_assigned: "default",
  provider_accepted: "default",
  provider_on_the_way: "default",
  provider_arrived: "success",
  in_progress: "warning",
  completed: "success",
  cancelled: "danger",
};

interface Props {
  profile: Profile;
  vehicles: Vehicle[];
  categories: ServiceCategory[];
  requests: ServiceRequest[];
  trustedContactsCount: number;
}

export function DriverOverviewClient({
  profile,
  vehicles,
  categories,
  requests,
  trustedContactsCount,
}: Props) {
  const router = useRouter();

  useEffect(() => {
    let supabase;
    try {
      supabase = createSupabaseBrowserClient();
    } catch {
      return;
    }
    const ch = supabase
      .channel(`driver-hub-${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "service_requests",
          filter: `driver_id=eq.${profile.id}`,
        },
        () => {
          router.refresh();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ch);
    };
  }, [profile.id, router]);

  const activeRequest = requests.find((r) =>
    ACTIVE_REQUEST_STATUSES.includes(r.status)
  );
  const completedCount = requests.filter((r) => r.status === "completed").length;

  return (
    <div className="space-y-6">
      {/* Top Emergency & Primary CTA Banner */}
      <div className="rounded-2xl bg-[#0a1628] text-white p-6 sm:p-8 shadow-lg relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(37,99,235,0.35),_transparent_55%)]" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
              Driver Assistance Hub
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold">
              Welcome back, {profile.full_name}
            </h1>
            <p className="text-sm text-slate-300 max-w-xl">
              {vehicles.length > 0
                ? `${vehicles.length} registered vehicle(s) ready. Request verified roadside assistance or trigger SOS anytime.`
                : "Register your vehicle first or directly request emergency roadside help with your GPS pin."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/driver/requests/new"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 hover:bg-blue-500 transition-colors"
            >
              Request Roadside Help
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/sos"
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3.5 text-sm font-semibold text-white hover:bg-red-500 transition-colors"
            >
              <ShieldAlert className="h-4 w-4" />
              SOS Emergency
            </Link>
          </div>
        </div>
      </div>

      {/* Active Request Highlight */}
      {activeRequest && (
        <Card className="border-blue-300 bg-blue-50/60">
          <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="h-2.5 w-2.5 rounded-full bg-blue-600 animate-pulse" />
                <span className="text-xs font-semibold uppercase tracking-wider text-blue-800">
                  Active Assistance Request
                </span>
                <Badge variant={STATUS_BADGE[activeRequest.status] ?? "default"}>
                  {activeRequest.status.replaceAll("_", " ")}
                </Badge>
              </div>
              <p className="font-semibold text-slate-900">
                {activeRequest.category_slug.replaceAll("_", " ").toUpperCase()} —{" "}
                {activeRequest.problem_description}
              </p>
              <p className="text-xs text-slate-600 flex items-center gap-3 flex-wrap">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {activeRequest.breakdown_address ||
                    `${activeRequest.breakdown_lat.toFixed(4)}, ${activeRequest.breakdown_lng.toFixed(4)}`}
                </span>
                {activeRequest.straight_line_distance_km != null && (
                  <span>
                    Geo distance:{" "}
                    {formatDistanceKm(activeRequest.straight_line_distance_km)}
                  </span>
                )}
              </p>
            </div>
            <Link
              href={`/driver/requests/${activeRequest.id}`}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 shrink-0"
            >
              Open Live Tracker
              <ArrowRight className="h-4 w-4" />
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Quick Stats & Vehicles Link */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Registered Vehicles
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {vehicles.length}
              </p>
            </div>
            <Link
              href="/driver/vehicles"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-200"
            >
              <Car className="h-4 w-4" />
              Manage
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Completed Requests
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {completedCount}
              </p>
            </div>
            <CheckCircle2 className="h-8 w-8 text-emerald-500" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Trusted SOS Contacts
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {trustedContactsCount}
              </p>
            </div>
            <Link
              href="/driver/vehicles"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-200"
            >
              Configure
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Quick Service Category Launchers */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            Select Assistance Type
          </h2>
          <Link
            href="/driver/vehicles"
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            Profile, Vehicles & SOS Contacts →
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => {
            const Icon = ICON_MAP[cat.slug] ?? Wrench;
            return (
              <Link
                key={cat.id}
                href={`/driver/requests/new?category=${cat.slug}`}
                className="group rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-blue-400 hover:shadow transition-all"
              >
                <div className="flex items-start justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-600">
                    Base {formatCurrencyINR(cat.base_price)}
                  </span>
                </div>
                <h3 className="mt-3 font-semibold text-slate-900 text-sm">
                  {cat.name}
                </h3>
                <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                  {cat.description}
                </p>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Request History */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4 text-blue-600" />
            Recent & Past Requests ({requests.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
              No roadside assistance requests yet. Use{" "}
              <Link
                href="/driver/requests/new"
                className="font-semibold text-blue-600 hover:underline"
              >
                Request Roadside Help
              </Link>{" "}
              whenever you need assistance.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2.5 pr-4">Service</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Location</th>
                    <th className="py-2.5 pr-4">Est. Cost</th>
                    <th className="py-2.5 pr-4">Created</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {requests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-medium text-slate-900 capitalize">
                        {req.category_slug.replaceAll("_", " ")}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={STATUS_BADGE[req.status] ?? "neutral"}>
                          {req.status.replaceAll("_", " ")}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600 max-w-[220px] truncate">
                        {req.breakdown_address ||
                          `${req.breakdown_lat.toFixed(4)}, ${req.breakdown_lng.toFixed(4)}`}
                      </td>
                      <td className="py-3 pr-4 text-xs font-semibold text-slate-800">
                        {req.final_cost != null
                          ? formatCurrencyINR(req.final_cost)
                          : req.estimated_cost != null
                          ? formatCurrencyINR(req.estimated_cost)
                          : "—"}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-500">
                        {formatDateTime(req.created_at)}
                      </td>
                      <td className="py-3 text-right">
                        <Link
                          href={`/driver/requests/${req.id}`}
                          className="text-xs font-semibold text-blue-600 hover:underline"
                        >
                          View / Track →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
