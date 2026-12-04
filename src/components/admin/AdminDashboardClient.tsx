"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  BarChart3,
  ShieldCheck,
  ClipboardList,
  AlertTriangle,
  Wrench,
  Users,
  CreditCard,
  Download,
  MapPin,
  CheckCircle2,
  XCircle,
  Ban,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { DynamicMap, type MapMarker } from "@/components/map/DynamicMap";
import { ACTIVE_REQUEST_STATUSES } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/input";
import { formatCurrencyINR, formatDateTime, formatDurationMinutes } from "@/lib/utils";
import type {
  Complaint,
  EmergencyAlert,
  Payment,
  Profile,
  ServiceCategory,
  ServiceProvider,
  ServiceRequest,
} from "@/types/database";

type AdminTab =
  | "overview"
  | "providers"
  | "requests"
  | "complaints"
  | "categories"
  | "users"
  | "payments";

interface Props {
  profiles: Profile[];
  providers: ServiceProvider[];
  requests: ServiceRequest[];
  categories: ServiceCategory[];
  payments: Payment[];
  complaints: Complaint[];
  emergencyAlerts: EmergencyAlert[];
}

export function AdminDashboardClient({
  profiles,
  providers,
  requests,
  categories,
  payments,
  complaints,
  emergencyAlerts,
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
      .channel("admin-live-ops")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "service_requests" },
        () => router.refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "service_providers" },
        () => router.refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "emergency_alerts" },
        () => router.refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "complaints" },
        () => router.refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payments" },
        () => router.refresh()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ch);
    };
  }, [router]);

  const [tab, setTab] = useState<AdminTab>("overview");
  const [selectedReqForMap, setSelectedReqForMap] =
    useState<ServiceRequest | null>(requests[0] ?? null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Category creation state
  const [catSlug, setCatSlug] = useState("");
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [catBase, setCatBase] = useState("499");
  const [catRate, setCatRate] = useState("25");

  // Metrics calculations
  const totalDrivers = profiles.filter((p) => p.role === "driver").length;
  const totalProviders = providers.length;
  const verifiedProviders = providers.filter(
    (p) => p.verification_status === "verified"
  ).length;
  const pendingProviders = providers.filter(
    (p) => p.verification_status === "pending"
  ).length;

  const totalRequests = requests.length;
  const activeRequests = requests.filter((r) =>
    ACTIVE_REQUEST_STATUSES.includes(r.status)
  ).length;
  const completedRequests = requests.filter(
    (r) => r.status === "completed"
  ).length;
  const cancelledRequests = requests.filter(
    (r) => r.status === "cancelled"
  ).length;

  // Response time analytics (created -> accepted, accepted -> arrived)
  const acceptDurations = requests
    .filter((r) => r.accepted_at)
    .map(
      (r) =>
        (new Date(r.accepted_at!).getTime() - new Date(r.created_at).getTime()) /
        60000
    );
  const arrivalDurations = requests
    .filter((r) => r.accepted_at && r.arrived_at)
    .map(
      (r) =>
        (new Date(r.arrived_at!).getTime() - new Date(r.accepted_at!).getTime()) /
        60000
    );

  const avgAcceptMin =
    acceptDurations.length > 0
      ? acceptDurations.reduce((a, b) => a + b, 0) / acceptDurations.length
      : null;
  const avgArrivalMin =
    arrivalDurations.length > 0
      ? arrivalDurations.reduce((a, b) => a + b, 0) / arrivalDurations.length
      : null;

  const categoryBreakdown = categories.map((cat) => ({
    name: cat.name,
    slug: cat.slug,
    count: requests.filter((r) => r.category_slug === cat.slug).length,
  }));
  const maxCatCount = Math.max(1, ...categoryBreakdown.map((c) => c.count));

  async function updateProviderStatus(
    providerId: string,
    status: "verified" | "rejected" | "suspended"
  ) {
    setBusyId(providerId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/providers/${providerId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verification_status: status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update provider");
      setNotice(`Provider marked as ${status}.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyId(null);
    }
  }

  async function updateComplaintStatus(
    complaintId: string,
    status: "open" | "investigating" | "resolved" | "dismissed"
  ) {
    setBusyId(complaintId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/complaints/${complaintId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || "Update failed");
      }
      setNotice(`Complaint marked ${status}.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update complaint");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleUserActive(userId: string, currentActive: boolean) {
    setBusyId(userId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !currentActive }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update user");
      setNotice(`User account ${!currentActive ? "activated" : "suspended"}.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "User update failed");
    } finally {
      setBusyId(null);
    }
  }

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("add-cat");
    setError(null);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: catSlug,
          name: catName,
          description: catDesc,
          base_price: Number(catBase),
          per_km_rate: Number(catRate),
          is_active: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Category creation failed");
      setCatSlug("");
      setCatName("");
      setCatDesc("");
      setNotice("Service category added.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error adding category");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleCategoryActive(cat: ServiceCategory) {
    setBusyId(cat.id);
    const res = await fetch("/api/admin/categories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: cat.id,
        name: cat.name,
        description: cat.description,
        base_price: cat.base_price,
        per_km_rate: cat.per_km_rate,
        is_active: !cat.is_active,
      }),
    });
    if (res.ok) router.refresh();
    setBusyId(null);
  }

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: "overview", label: "Analytics & SOS", icon: BarChart3 },
    { id: "providers", label: "Providers", icon: ShieldCheck, badge: pendingProviders },
    { id: "requests", label: "Requests Monitor", icon: ClipboardList, badge: activeRequests },
    {
      id: "complaints",
      label: "Complaints",
      icon: AlertTriangle,
      badge: complaints.filter((c) => c.status === "open").length,
    },
    { id: "categories", label: "Service Categories", icon: Wrench },
    { id: "users", label: "Users", icon: Users },
    { id: "payments", label: "Payments", icon: CreditCard },
  ];

  const mapMarkers: MapMarker[] = selectedReqForMap
    ? [
        {
          id: "req-loc",
          lat: selectedReqForMap.breakdown_lat,
          lng: selectedReqForMap.breakdown_lng,
          label: `Request ${selectedReqForMap.id.slice(0, 8)} (${selectedReqForMap.status})`,
          color: "red",
        },
      ]
    : [];

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Sidebar Navigation */}
      <aside className="lg:col-span-3">
        <Card className="bg-[#0a1628] text-white border-slate-800 sticky top-20">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm uppercase tracking-wider text-blue-300">
              Admin Operations
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 p-3 pt-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-blue-600 text-white"
                      : "text-slate-300 hover:bg-white/10"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  {item.badge != null && item.badge > 0 && (
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="pt-3 border-t border-slate-800">
              <a
                href="/api/admin/reports"
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV Report
              </a>
            </div>
          </CardContent>
        </Card>
      </aside>

      {/* Main Content */}
      <div className="lg:col-span-9 space-y-6">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {notice}
          </div>
        )}

        {/* TAB 1: ANALYTICS OVERVIEW */}
        {tab === "overview" && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Total Drivers", val: totalDrivers },
                { label: "Total Providers", val: totalProviders },
                { label: "Verified Providers", val: verifiedProviders },
                { label: "Pending Verification", val: pendingProviders },
                { label: "Total Requests", val: totalRequests },
                { label: "Active Requests", val: activeRequests },
                { label: "Completed Requests", val: completedRequests },
                { label: "Cancelled Requests", val: cancelledRequests },
              ].map((kpi) => (
                <Card key={kpi.label}>
                  <CardContent className="p-4">
                    <p className="text-xs font-medium text-slate-500">
                      {kpi.label}
                    </p>
                    <p className="text-2xl font-bold text-slate-900 mt-1">
                      {kpi.val}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Response Time Analytics
                  </CardTitle>
                  <CardDescription>
                    Calculated from persisted request lifecycle timestamps.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <span className="text-slate-600">
                      Avg Time to Provider Acceptance
                    </span>
                    <span className="font-bold text-blue-700">
                      {formatDurationMinutes(avgAcceptMin)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <span className="text-slate-600">
                      Avg Travel Time (Accept → Arrival)
                    </span>
                    <span className="font-bold text-emerald-700">
                      {formatDurationMinutes(avgArrivalMin)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <span className="text-slate-600">
                      Collected Revenue (Paid)
                    </span>
                    <span className="font-bold text-slate-900">
                      {formatCurrencyINR(
                        payments
                          .filter((p) => p.status === "paid")
                          .reduce((s, p) => s + Number(p.amount), 0)
                      )}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Requests by Service Category
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {categoryBreakdown.map((item) => (
                    <div key={item.slug} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-700">
                          {item.name}
                        </span>
                        <span className="font-bold text-slate-900">
                          {item.count}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600"
                          style={{
                            width: `${Math.round((item.count / maxCatCount) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Active SOS Alerts */}
            <Card className="border-red-200">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2 text-red-700">
                  <ShieldAlert className="h-4 w-4" />
                  SOS Emergency Alerts ({emergencyAlerts.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {emergencyAlerts.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No SOS emergency alerts logged.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {emergencyAlerts.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50/50 p-3 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <Badge
                              variant={a.status === "active" ? "danger" : "success"}
                            >
                              {a.status.toUpperCase()}
                            </Badge>
                            <span className="font-semibold text-slate-900">
                              {a.driver?.full_name ?? "Driver"}
                            </span>
                            <span className="font-mono text-slate-600">
                              {a.latitude.toFixed(5)}, {a.longitude.toFixed(5)}
                            </span>
                          </div>
                          <p className="text-slate-600 mt-1">
                            {a.address_hint || "No address hint"} ·{" "}
                            {formatDateTime(a.created_at)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 2: PROVIDER VERIFICATION & MANAGEMENT */}
        {tab === "providers" && (
          <Card>
            <CardHeader>
              <CardTitle>Service Provider Applications & Verification</CardTitle>
              <CardDescription>
                Only verified providers can toggle Online and receive breakdown assignments.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {providers.length === 0 ? (
                <p className="text-sm text-slate-500">No service providers registered yet.</p>
              ) : (
                providers.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900">
                          {p.business_name}
                        </span>
                        <Badge
                          variant={
                            p.verification_status === "verified"
                              ? "success"
                              : p.verification_status === "pending"
                              ? "warning"
                              : "danger"
                          }
                        >
                          {p.verification_status.toUpperCase()}
                        </Badge>
                        <Badge variant={p.is_available ? "default" : "neutral"}>
                          {p.is_available ? "Online" : "Offline"}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-600">
                        Area: {p.operating_area} ({p.service_radius_km} km) · Phone:{" "}
                        {p.contact_phone}
                        {p.license_number ? ` · License: ${p.license_number}` : ""}
                      </p>
                      <p className="text-xs text-slate-500">
                        Services:{" "}
                        {p.services?.map((s) => s.category_slug).join(", ") || "None"}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="success"
                        disabled={busyId === p.id || p.verification_status === "verified"}
                        onClick={() => updateProviderStatus(p.id, "verified")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verify
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === p.id || p.verification_status === "rejected"}
                        onClick={() => updateProviderStatus(p.id, "rejected")}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={busyId === p.id || p.verification_status === "suspended"}
                        onClick={() => updateProviderStatus(p.id, "suspended")}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Suspend
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}

        {/* TAB 3: REQUEST MONITORING */}
        {tab === "requests" && (
          <div className="space-y-6">
            {selectedReqForMap && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-red-600" />
                    Request Location Inspector —{" "}
                    {selectedReqForMap.category_slug.replaceAll("_", " ").toUpperCase()}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <DynamicMap
                    center={[
                      selectedReqForMap.breakdown_lat,
                      selectedReqForMap.breakdown_lng,
                    ]}
                    markers={mapMarkers}
                    heightClassName="h-64"
                  />
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle>All Assistance Requests ({requests.length})</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Driver</th>
                      <th className="py-2 pr-3">Assigned Provider</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Geo Dist</th>
                      <th className="py-2 pr-3">Cost</th>
                      <th className="py-2 text-right">Map</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {requests.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 font-semibold capitalize">
                          {r.category_slug.replaceAll("_", " ")}
                        </td>
                        <td className="py-2.5 pr-3">
                          {r.driver?.full_name ?? "—"}
                        </td>
                        <td className="py-2.5 pr-3">
                          {r.provider?.business_name ?? "Unassigned"}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge variant="default">
                            {r.status.replaceAll("_", " ")}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-3">
                          {r.straight_line_distance_km != null
                            ? `${r.straight_line_distance_km} km`
                            : "—"}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold">
                          {formatCurrencyINR(
                            r.final_cost ?? r.estimated_cost ?? 0
                          )}
                        </td>
                        <td className="py-2.5 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedReqForMap(r)}
                          >
                            Locate
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 4: COMPLAINTS */}
        {tab === "complaints" && (
          <Card>
            <CardHeader>
              <CardTitle>Complaints & Incident Queue ({complaints.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {complaints.length === 0 ? (
                <p className="text-sm text-slate-500">No complaints filed.</p>
              ) : (
                complaints.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-200 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <p className="font-semibold text-sm text-slate-900">
                          {c.subject}
                        </p>
                        <p className="text-xs text-slate-500">
                          By {c.reporter?.full_name ?? "User"} ·{" "}
                          {formatDateTime(c.created_at)}
                        </p>
                      </div>
                      <Select
                        className="w-40"
                        value={c.status}
                        disabled={busyId === c.id}
                        onChange={(e) =>
                          updateComplaintStatus(
                            c.id,
                            e.target.value as
                              | "open"
                              | "investigating"
                              | "resolved"
                              | "dismissed"
                          )
                        }
                      >
                        <option value="open">Open</option>
                        <option value="investigating">Investigating</option>
                        <option value="resolved">Resolved</option>
                        <option value="dismissed">Dismissed</option>
                      </Select>
                    </div>
                    <p className="text-xs text-slate-700">{c.description}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}

        {/* TAB 5: SERVICE CATEGORIES */}
        {tab === "categories" && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Add New Service Category</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={addCategory} className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="cat-slug">Slug</Label>
                    <Input
                      id="cat-slug"
                      required
                      value={catSlug}
                      onChange={(e) => setCatSlug(e.target.value)}
                      placeholder="ev_mobile_charge"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cat-name">Name</Label>
                    <Input
                      id="cat-name"
                      required
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      placeholder="EV Mobile Charging"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cat-base">Base Price (INR)</Label>
                    <Input
                      id="cat-base"
                      type="number"
                      required
                      value={catBase}
                      onChange={(e) => setCatBase(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cat-rate">Per-Km Rate (INR)</Label>
                    <Input
                      id="cat-rate"
                      type="number"
                      required
                      value={catRate}
                      onChange={(e) => setCatRate(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <Label htmlFor="cat-desc">Description</Label>
                    <Input
                      id="cat-desc"
                      value={catDesc}
                      onChange={(e) => setCatDesc(e.target.value)}
                      placeholder="Portable emergency EV booster..."
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Button type="submit" disabled={busyId === "add-cat"}>
                      {busyId === "add-cat" && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      Add Service Category
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Active Service Catalog ({categories.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 p-3.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {cat.name}{" "}
                        <span className="font-mono text-slate-400">
                          ({cat.slug})
                        </span>
                      </p>
                      <p className="text-slate-600">
                        Base {formatCurrencyINR(cat.base_price)} +{" "}
                        {formatCurrencyINR(cat.per_km_rate)}/km
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={cat.is_active ? "outline" : "success"}
                      disabled={busyId === cat.id}
                      onClick={() => toggleCategoryActive(cat)}
                    >
                      {cat.is_active ? "Disable" : "Enable"}
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 6: USERS */}
        {tab === "users" && (
          <Card>
            <CardHeader>
              <CardTitle>Platform Users ({profiles.length})</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Email</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">City</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {profiles.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-3 font-semibold">{u.full_name}</td>
                      <td className="py-2.5 pr-3">{u.email}</td>
                      <td className="py-2.5 pr-3 uppercase font-medium">{u.role}</td>
                      <td className="py-2.5 pr-3">{u.city ?? "—"}</td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={u.is_active ? "success" : "danger"}>
                          {u.is_active ? "Active" : "Suspended"}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        {u.role !== "admin" && (
                          <Button
                            size="sm"
                            variant={u.is_active ? "destructive" : "success"}
                            disabled={busyId === u.id}
                            onClick={() => toggleUserActive(u.id, u.is_active)}
                          >
                            {u.is_active ? "Suspend" : "Activate"}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}

        {/* TAB 7: PAYMENTS */}
        {tab === "payments" && (
          <Card>
            <CardHeader>
              <CardTitle>Payments Ledger ({payments.length})</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {payments.length === 0 ? (
                <p className="text-sm text-slate-500">No payments recorded yet.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Request ID</th>
                      <th className="py-2 pr-3">Method</th>
                      <th className="py-2 pr-3">Amount</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Razorpay ID</th>
                      <th className="py-2">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-3 font-mono">
                          {p.request_id.slice(0, 8)}
                        </td>
                        <td className="py-2.5 pr-3 uppercase font-semibold">
                          {p.method}
                        </td>
                        <td className="py-2.5 pr-3 font-bold">
                          {formatCurrencyINR(p.amount)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge
                            variant={p.status === "paid" ? "success" : "warning"}
                          >
                            {p.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-3 font-mono">
                          {p.razorpay_payment_id ?? "—"}
                        </td>
                        <td className="py-2.5">
                          {formatDateTime(p.paid_at ?? p.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

