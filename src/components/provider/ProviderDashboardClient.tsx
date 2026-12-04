"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Power,
  ShieldCheck,
  ShieldAlert,
  Star,
  IndianRupee,
  Loader2,
  AlertCircle,
  LocateFixed,
  Wrench,
  Phone,
  Car,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { DynamicMap, type MapMarker } from "@/components/map/DynamicMap";
import { fetchOsrmRoute, type OsrmRouteResult } from "@/lib/geo/osrm";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/input";
import { formatCurrencyINR, formatDateTime, formatDistanceKm } from "@/lib/utils";
import type {
  Payment,
  Profile,
  ProviderLocation,
  RequestAssignment,
  Review,
  ServiceCategory,
  ServiceProvider,
  ServiceRequest,
} from "@/types/database";

interface Props {
  profile: Profile;
  initialProvider: ServiceProvider | null;
  categories: ServiceCategory[];
  initialLocation: ProviderLocation | null;
  initialAssignments: RequestAssignment[];
  initialRequests: ServiceRequest[];
  initialPayments: Payment[];
  initialReviews: Review[];
  demoModeEnabled: boolean;
  supabaseReady: boolean;
}

const NEXT_STATUS: Record<
  string,
  { next: "provider_on_the_way" | "provider_arrived" | "in_progress" | "completed"; label: string }
> = {
  provider_accepted: { next: "provider_on_the_way", label: "Start Driving (On the Way)" },
  provider_on_the_way: { next: "provider_arrived", label: "Mark Arrived at Scene" },
  provider_arrived: { next: "in_progress", label: "Start Roadside Service" },
  in_progress: { next: "completed", label: "Complete Job" },
};

export function ProviderDashboardClient({
  profile,
  initialProvider,
  categories,
  initialLocation,
  initialAssignments,
  initialRequests,
  initialPayments,
  initialReviews,
  demoModeEnabled,
  supabaseReady,
}: Props) {
  const router = useRouter();
  const [providerOverride, setProviderOverride] = useState<ServiceProvider | null>(null);
  const [locationOverride, setLocationOverride] = useState<ProviderLocation | null>(null);
  const provider = providerOverride ?? initialProvider;
  const location = locationOverride ?? initialLocation;
  const assignments = initialAssignments;
  const requests = initialRequests;
  const payments = initialPayments;
  const reviews = initialReviews;
  const [osrmRoute, setOsrmRoute] = useState<OsrmRouteResult | null>(null);

  // Onboarding / settings form state
  const [businessName, setBusinessName] = useState(
    initialProvider?.business_name ?? `${profile.full_name} Roadside Works`
  );
  const [contactPhone, setContactPhone] = useState(
    initialProvider?.contact_phone ?? profile.phone ?? ""
  );
  const [operatingArea, setOperatingArea] = useState(
    initialProvider?.operating_area ?? profile.city ?? "Pune"
  );
  const [radiusKm, setRadiusKm] = useState(
    String(initialProvider?.service_radius_km ?? 25)
  );
  const [licenseNumber, setLicenseNumber] = useState(
    initialProvider?.license_number ?? ""
  );
  const [selectedCats, setSelectedCats] = useState<string[]>(
    initialProvider?.services?.map((s) => s.category_slug) ?? ["mechanic", "tyre_repair"]
  );
  const [showSettings, setShowSettings] = useState(!initialProvider);
  const [savingProfile, setSavingProfile] = useState(false);

  const [togglingOnline, setTogglingOnline] = useState(false);
  const [updatingLoc, setUpdatingLoc] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const activeJob = requests.find((r) =>
    ["provider_accepted", "provider_on_the_way", "provider_arrived", "in_progress"].includes(
      r.status
    )
  );
  const pendingOffers = assignments.filter((a) => a.status === "offered");
  const completedJobs = requests.filter((r) => r.status === "completed");
  const totalEarnings = payments
    .filter((p) => p.status === "paid")
    .reduce((sum, p) => sum + Number(p.amount), 0);

  const refreshData = useCallback(() => {
    router.refresh();
  }, [router]);

  // Realtime subscription (Supabase) or Demo polling fallback
  useEffect(() => {
    if (!provider) return;
    if (!supabaseReady) {
      const timer = setInterval(() => {
        refreshData();
      }, 4000);
      return () => clearInterval(timer);
    }

    let supabase;
    try {
      supabase = createSupabaseBrowserClient();
    } catch {
      return;
    }

    const channel = supabase
      .channel(`provider-${provider.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "request_assignments",
          filter: `provider_id=eq.${provider.id}`,
        },
        () => {
          refreshData();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "service_requests",
          filter: `assigned_provider_id=eq.${provider.id}`,
        },
        () => {
          refreshData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [provider, supabaseReady, refreshData]);

  // Fetch OSRM route to active job
  useEffect(() => {
    if (!activeJob || !location) return;
    let cancelled = false;
    fetchOsrmRoute(
      { latitude: location.latitude, longitude: location.longitude },
      { latitude: activeJob.breakdown_lat, longitude: activeJob.breakdown_lng }
    ).then((res) => {
      if (!cancelled) setOsrmRoute(res);
    });
    return () => {
      cancelled = true;
    };
  }, [activeJob, location]);

  const activeOsrmRoute = activeJob && location ? osrmRoute : null;

  async function saveProviderProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/provider/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business_name: businessName,
          contact_phone: contactPhone,
          operating_area: operatingArea,
          service_radius_km: Number(radiusKm),
          license_number: licenseNumber || null,
          categories: selectedCats,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save provider profile");
      setProviderOverride(json.provider);
      setShowSettings(false);
      setNotice("Provider profile saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSavingProfile(false);
    }
  }

  async function toggleAvailability() {
    if (!provider) return;
    setTogglingOnline(true);
    setError(null);
    try {
      const next = !provider.is_available;
      const res = await fetch("/api/provider/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_available: next }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to update availability");
      setProviderOverride((prev) => {
        const base = prev ?? initialProvider;
        return base ? { ...base, is_available: json.provider.is_available } : null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to toggle availability");
    } finally {
      setTogglingOnline(false);
    }
  }

  async function updateGpsFromBrowser() {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported in this browser.");
      return;
    }
    setUpdatingLoc(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch("/api/provider/location", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              speed_kmh: pos.coords.speed ? pos.coords.speed * 3.6 : null,
              heading: pos.coords.heading ?? null,
              is_simulated: false,
            }),
          });
          const json = await res.json();
          if (!res.ok) throw new Error(json.error || "Failed to update GPS");
          setLocationOverride(json.location);
          setNotice("Live browser GPS coordinates updated.");
        } catch (err) {
          setError(err instanceof Error ? err.message : "GPS save error");
        } finally {
          setUpdatingLoc(false);
        }
      },
      (geoErr) => {
        setUpdatingLoc(false);
        setError(`Browser GPS error: ${geoErr.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function setDemoBaseGps() {
    setUpdatingLoc(true);
    setError(null);
    try {
      const res = await fetch("/api/provider/location", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude: 18.5455,
          longitude: 73.8125,
          speed_kmh: 0,
          is_simulated: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to set demo GPS");
      setLocationOverride(json.location);
      setNotice("Simulated demo GPS base location saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo GPS error");
    } finally {
      setUpdatingLoc(false);
    }
  }

  async function simulateMoveTowardBreakdown() {
    if (!demoModeEnabled || !activeJob || !location) return;
    setUpdatingLoc(true);
    const nextLat =
      location.latitude + (activeJob.breakdown_lat - location.latitude) * 0.35;
    const nextLng =
      location.longitude + (activeJob.breakdown_lng - location.longitude) * 0.35;
    try {
      const res = await fetch("/api/provider/location", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude: nextLat,
          longitude: nextLng,
          speed_kmh: 38,
          is_simulated: true,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setLocationOverride(json.location);
        setNotice("Simulated demo GPS step recorded toward breakdown.");
      }
    } finally {
      setUpdatingLoc(false);
    }
  }

  async function respondToOffer(assignmentId: string, accept: boolean) {
    setRespondingId(assignmentId);
    setError(null);
    try {
      const res = await fetch(`/api/provider/assignments/${assignmentId}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accept,
          rejection_reason: accept ? null : "Provider unavailable at this moment",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to respond to request");
      setNotice(
        accept
          ? "Request accepted! Navigate to breakdown location."
          : "Request declined and reassigned to next nearest provider."
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error responding to request");
    } finally {
      setRespondingId(null);
    }
  }

  async function advanceJobStatus(
    requestId: string,
    nextStatus: "provider_on_the_way" | "provider_arrived" | "in_progress" | "completed"
  ) {
    setUpdatingStatus(true);
    setError(null);
    try {
      const res = await fetch(`/api/provider/requests/${requestId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update job status");
      setNotice(`Job marked as ${nextStatus.replaceAll("_", " ")}.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setUpdatingStatus(false);
    }
  }

  function toggleCategory(slug: string) {
    setSelectedCats((prev) =>
      prev.includes(slug) ? prev.filter((c) => c !== slug) : [...prev, slug]
    );
  }

  const mapMarkers: MapMarker[] = [];
  if (location) {
    mapMarkers.push({
      id: "provider",
      lat: location.latitude,
      lng: location.longitude,
      label: `Your Location (${location.is_simulated ? "SIMULATED DEMO GPS" : "Live GPS"})`,
      color: "blue",
    });
  }
  if (activeJob) {
    mapMarkers.push({
      id: "breakdown",
      lat: activeJob.breakdown_lat,
      lng: activeJob.breakdown_lng,
      label: `Breakdown: ${activeJob.driver?.full_name ?? "Driver"}`,
      color: "red",
    });
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* Provider Status Header */}
      {provider && (
        <Card className="border-slate-200">
          <CardContent className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl font-bold text-slate-900">
                  {provider.business_name}
                </h1>
                <Badge
                  variant={
                    provider.verification_status === "verified"
                      ? "success"
                      : provider.verification_status === "pending"
                      ? "warning"
                      : "danger"
                  }
                >
                  {provider.verification_status === "verified" ? (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5" />
                  )}
                  {provider.verification_status.toUpperCase()}
                </Badge>
                <Badge variant={provider.is_available ? "success" : "neutral"}>
                  {provider.is_available ? "ONLINE" : "OFFLINE"}
                </Badge>
              </div>
              <p className="text-xs text-slate-600">
                Operating Area: {provider.operating_area} · Radius:{" "}
                {provider.service_radius_km} km · Phone: {provider.contact_phone}
              </p>
              {provider.verification_status !== "verified" && (
                <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5 mt-2">
                  Verification Pending/Restricted: Only admin-verified providers
                  can go online and receive customer breakdown requests.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={updateGpsFromBrowser}
                disabled={updatingLoc}
              >
                {updatingLoc ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LocateFixed className="h-4 w-4" />
                )}
                Update GPS
              </Button>
              {demoModeEnabled && !location && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={setDemoBaseGps}
                  disabled={updatingLoc}
                >
                  Set Demo GPS
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowSettings((v) => !v)}
              >
                <Wrench className="h-4 w-4" />
                {showSettings ? "Hide Settings" : "Edit Services & Profile"}
              </Button>
              <Button
                variant={provider.is_available ? "destructive" : "success"}
                onClick={toggleAvailability}
                disabled={
                  togglingOnline || provider.verification_status !== "verified"
                }
              >
                {togglingOnline ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Power className="h-4 w-4" />
                )}
                {provider.is_available ? "Go Offline" : "Go Online"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Onboarding / Profile Settings Form */}
      {showSettings && (
        <Card>
          <CardHeader>
            <CardTitle>
              {provider
                ? "Update Service Provider Profile"
                : "Complete Provider Onboarding"}
            </CardTitle>
            <CardDescription>
              Submit workshop/mechanic details and service categories for Admin
              verification.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveProviderProfile} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="b-name">Workshop / Business Name</Label>
                  <Input
                    id="b-name"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="b-phone">Dispatch Contact Phone</Label>
                  <Input
                    id="b-phone"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="b-area">Operating City / Highway Corridor</Label>
                  <Input
                    id="b-area"
                    required
                    value={operatingArea}
                    onChange={(e) => setOperatingArea(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="b-rad">Radius (km)</Label>
                    <Input
                      id="b-rad"
                      type="number"
                      min={1}
                      max={200}
                      required
                      value={radiusKm}
                      onChange={(e) => setRadiusKm(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="b-lic">License / GST (Optional)</Label>
                    <Input
                      id="b-lic"
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Service Categories Offered</Label>
                <div className="grid gap-2 sm:grid-cols-3">
                  {categories.map((cat) => {
                    const checked = selectedCats.includes(cat.slug);
                    return (
                      <button
                        type="button"
                        key={cat.slug}
                        onClick={() => toggleCategory(cat.slug)}
                        className={`rounded-lg border p-3 text-left text-xs transition-colors cursor-pointer ${
                          checked
                            ? "border-blue-600 bg-blue-50 text-blue-900 font-semibold"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <Button type="submit" disabled={savingProfile || selectedCats.length === 0}>
                {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Provider Profile
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Metrics Row */}
      {provider && (
        <div className="grid gap-4 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">Total Earnings</p>
                <p className="text-xl font-bold text-slate-900 mt-0.5">
                  {formatCurrencyINR(totalEarnings)}
                </p>
              </div>
              <IndianRupee className="h-7 w-7 text-emerald-600" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">Completed Jobs</p>
                <p className="text-xl font-bold text-slate-900 mt-0.5">
                  {provider.completed_jobs}
                </p>
              </div>
              <CheckCircle2 className="h-7 w-7 text-blue-600" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">Average Rating</p>
                <p className="text-xl font-bold text-slate-900 mt-0.5">
                  {Number(provider.rating_avg).toFixed(1)} / 5.0
                </p>
              </div>
              <Star className="h-7 w-7 text-amber-500" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">GPS Coordinates</p>
                <p className="text-xs font-mono font-semibold text-slate-800 mt-1">
                  {location
                    ? `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`
                    : "Not set"}
                </p>
                {location?.is_simulated && (
                  <span className="text-[10px] font-semibold text-amber-700">
                    SIMULATED DEMO GPS
                  </span>
                )}
              </div>
              <MapPin className="h-6 w-6 text-slate-500" />
            </CardContent>
          </Card>
        </div>
      )}

      {/* Incoming Request Offers */}
      {provider && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="h-4 w-4 text-amber-600" />
              Incoming Dispatch Offers ({pendingOffers.length})
            </CardTitle>
            <CardDescription>
              Accept or reject matched breakdown requests before offer expiry.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {pendingOffers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                {provider.is_available
                  ? "No pending requests right now. Keep this dashboard open for real-time offers."
                  : "Go Online to start receiving matched roadside assistance requests."}
              </div>
            ) : (
              <div className="space-y-3">
                {pendingOffers.map((offer) => (
                  <div
                    key={offer.id}
                    className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="default">
                          Attempt #{offer.attempt_number}
                        </Badge>
                        <span className="text-sm font-bold text-slate-900 capitalize">
                          {offer.request?.category_slug.replaceAll("_", " ") ?? "Assistance"}
                        </span>
                        <span className="text-xs text-slate-600">
                          Straight-line distance:{" "}
                          {formatDistanceKm(offer.haversine_distance_km)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700">
                        {offer.request?.problem_description}
                      </p>
                      <p className="text-xs text-slate-500">
                        Location:{" "}
                        {offer.request?.breakdown_address ||
                          `${offer.request?.breakdown_lat.toFixed(4)}, ${offer.request?.breakdown_lng.toFixed(4)}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={respondingId === offer.id}
                        onClick={() => respondToOffer(offer.id, false)}
                      >
                        Reject
                      </Button>
                      <Button
                        variant="success"
                        size="sm"
                        disabled={respondingId === offer.id}
                        onClick={() => respondToOffer(offer.id, true)}
                      >
                        {respondingId === offer.id && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        Accept Job
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Active Job Management & Navigation Map */}
      {activeJob && (
        <Card className="border-emerald-300">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Navigation className="h-4 w-4 text-emerald-600" />
                Active Job — {activeJob.category_slug.replaceAll("_", " ").toUpperCase()}
              </CardTitle>
              <Badge variant="success">
                {activeJob.status.replaceAll("_", " ").toUpperCase()}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
                <p className="font-semibold text-slate-900">
                  Customer: {activeJob.driver?.full_name ?? "Stranded Driver"}
                </p>
                {activeJob.driver?.phone && (
                  <a
                    href={`tel:${activeJob.driver.phone}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    Call {activeJob.driver.phone}
                  </a>
                )}
                {activeJob.vehicle && (
                  <p className="text-xs text-slate-700 flex items-center gap-1.5 pt-1">
                    <Car className="h-3.5 w-3.5 text-slate-500" />
                    {activeJob.vehicle.registration_number} · {activeJob.vehicle.brand}{" "}
                    {activeJob.vehicle.model} ({activeJob.vehicle.fuel_type})
                  </p>
                )}
                <p className="text-xs text-slate-600 pt-1">
                  <strong>Problem:</strong> {activeJob.problem_description}
                </p>
                {activeJob.additional_instructions && (
                  <p className="text-xs text-slate-600">
                    <strong>Notes:</strong> {activeJob.additional_instructions}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Haversine Geo Distance:</span>
                  <span className="font-semibold">
                    {formatDistanceKm(activeJob.straight_line_distance_km)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">OSRM Road Distance:</span>
                  <span className="font-semibold">
                    {activeOsrmRoute?.available
                      ? formatDistanceKm(activeOsrmRoute.roadDistanceKm)
                      : "Unavailable (using OSM link)"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Estimated Road ETA:</span>
                  <span className="font-semibold">
                    {activeOsrmRoute?.etaMinutes ? `${activeOsrmRoute.etaMinutes} min` : "—"}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={`https://www.openstreetmap.org/directions?from=${location?.latitude ?? ""},${location?.longitude ?? ""}&to=${activeJob.breakdown_lat},${activeJob.breakdown_lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Navigation className="h-3.5 w-3.5 text-blue-600" />
                  Open OSM Navigation
                </a>
                {demoModeEnabled && location && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={simulateMoveTowardBreakdown}
                    disabled={updatingLoc}
                  >
                    Simulate Demo GPS Step
                  </Button>
                )}
              </div>

              {NEXT_STATUS[activeJob.status] && (
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  {NEXT_STATUS[activeJob.status].next === "completed" && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs flex items-center justify-between">
                      <span className="text-slate-600">
                        Final Service Amount (Auto-Calculated):
                      </span>
                      <span className="font-bold text-emerald-700 text-sm">
                        {formatCurrencyINR(activeJob.estimated_cost ?? 499)}
                      </span>
                    </div>
                  )}
                  <Button
                    className="w-full"
                    disabled={updatingStatus}
                    onClick={() =>
                      advanceJobStatus(
                        activeJob.id,
                        NEXT_STATUS[activeJob.status].next
                      )
                    }
                  >
                    {updatingStatus && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    {NEXT_STATUS[activeJob.status].label}
                  </Button>
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              <DynamicMap
                center={[activeJob.breakdown_lat, activeJob.breakdown_lng]}
                markers={mapMarkers}
                routePolyline={activeOsrmRoute?.geometry ?? []}
                heightClassName="h-80"
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Completed Jobs & Reviews */}
      {provider && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Completed Jobs ({completedJobs.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {completedJobs.length === 0 ? (
                <p className="text-sm text-slate-500">No completed jobs yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {completedJobs.slice(0, 8).map((job) => (
                    <div
                      key={job.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 capitalize">
                          {job.category_slug.replaceAll("_", " ")}
                        </p>
                        <p className="text-slate-500">
                          {formatDateTime(job.completed_at ?? job.updated_at)}
                        </p>
                      </div>
                      <span className="font-bold text-emerald-700">
                        {formatCurrencyINR(
                          job.final_cost ?? job.estimated_cost ?? 0
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Customer Reviews ({reviews.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {reviews.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Customer reviews will appear after completed jobs.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {reviews.slice(0, 8).map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-lg border border-slate-200 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">
                          {rev.driver?.full_name ?? "Verified Driver"}
                        </span>
                        <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                          <Star className="h-3.5 w-3.5 fill-amber-500" />
                          {rev.rating}/5
                        </span>
                      </div>
                      {rev.comment && (
                        <p className="text-slate-600">{rev.comment}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
