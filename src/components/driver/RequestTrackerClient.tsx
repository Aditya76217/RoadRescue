"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Phone,
  Star,
  MapPin,
  Navigation,
  RefreshCw,
  XCircle,
  CreditCard,
  Banknote,
  AlertCircle,
  Loader2,
  Flag,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { DynamicMap, type MapMarker } from "@/components/map/DynamicMap";
import { fetchOsrmRoute, type OsrmRouteResult } from "@/lib/geo/osrm";
import {
  LOCATION_SHARING_STATUSES,
  REQUEST_STATUS_STEPS,
} from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Textarea } from "@/components/ui/input";
import { formatCurrencyINR, formatDateTime, formatDistanceKm } from "@/lib/utils";
import type {
  Payment,
  ProviderLocation,
  Review,
  ServiceRequest,
} from "@/types/database";

interface Props {
  request: ServiceRequest;
  initialProviderLocation: ProviderLocation | null;
  initialPayment: Payment | null;
  initialReview: Review | null;
  razorpayConfigured: boolean;
  supabaseReady: boolean;
}

export function RequestTrackerClient({
  request,
  initialProviderLocation,
  initialPayment,
  initialReview,
  razorpayConfigured,
  supabaseReady,
}: Props) {
  const router = useRouter();
  const [liveProviderLoc, setLiveProviderLoc] =
    useState<ProviderLocation | null>(null);
  const [osrmRoute, setOsrmRoute] = useState<OsrmRouteResult | null>(null);
  const [paymentOverride, setPaymentOverride] = useState<Payment | null>(null);
  const [reviewOverride, setReviewOverride] = useState<Review | null>(null);

  const [retrying, setRetrying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [paying, setPaying] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  const [showComplaint, setShowComplaint] = useState(false);
  const [complaintSubject, setComplaintSubject] = useState("");
  const [complaintDesc, setComplaintDesc] = useState("");
  const [submittingComplaint, setSubmittingComplaint] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canShareLocation = LOCATION_SHARING_STATUSES.includes(request.status);
  const providerLocation = canShareLocation
    ? liveProviderLoc ?? initialProviderLocation
    : null;
  const payment = paymentOverride ?? initialPayment;
  const review = reviewOverride ?? initialReview;

  // Realtime subscription (Supabase) or Demo polling fallback
  useEffect(() => {
    if (!supabaseReady) {
      if (["completed", "cancelled"].includes(request.status)) return;
      const timer = setInterval(() => {
        router.refresh();
      }, 4000);
      return () => clearInterval(timer);
    }

    let supabase;
    try {
      supabase = createSupabaseBrowserClient();
    } catch {
      return;
    }

    const reqChannel = supabase
      .channel(`track-req-${request.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "service_requests",
          filter: `id=eq.${request.id}`,
        },
        () => {
          router.refresh();
        }
      )
      .subscribe();

    let locChannel: ReturnType<typeof supabase.channel> | null = null;
    if (request.assigned_provider_id && canShareLocation) {
      locChannel = supabase
        .channel(`track-loc-${request.assigned_provider_id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "provider_locations",
            filter: `provider_id=eq.${request.assigned_provider_id}`,
          },
          (payload) => {
            if (payload.new && typeof payload.new === "object") {
              setLiveProviderLoc(payload.new as ProviderLocation);
            }
          }
        )
        .subscribe();
    }

    return () => {
      supabase.removeChannel(reqChannel);
      if (locChannel) supabase.removeChannel(locChannel);
    };
  }, [request.id, request.assigned_provider_id, request.status, canShareLocation, supabaseReady, router]);

  // Compute live OSRM road route when provider location is shared
  useEffect(() => {
    if (!providerLocation) return;
    let cancelled = false;
    fetchOsrmRoute(
      {
        latitude: providerLocation.latitude,
        longitude: providerLocation.longitude,
      },
      {
        latitude: request.breakdown_lat,
        longitude: request.breakdown_lng,
      }
    ).then((res) => {
      if (!cancelled) setOsrmRoute(res);
    });
    return () => {
      cancelled = true;
    };
  }, [providerLocation, request.breakdown_lat, request.breakdown_lng]);

  async function retryMatch() {
    setRetrying(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/requests/${request.id}/rematch`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Match retry failed");
      if (json.match?.matched) {
        setNotice(`Matched with ${json.match.business_name}!`);
      } else {
        setNotice(
          "No additional verified available provider found right now. Request remains active."
        );
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rematch error");
    } finally {
      setRetrying(false);
    }
  }

  async function cancelRequest() {
    setCancelling(true);
    setError(null);
    try {
      const res = await fetch(`/api/requests/${request.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Cancelled by driver" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Cancellation failed");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to cancel request");
    } finally {
      setCancelling(false);
    }
  }

  async function payCash() {
    setPaying(true);
    setError(null);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cash", request_id: request.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Cash payment recording failed");
      setPaymentOverride(json.payment);
      setNotice("Cash payment recorded.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment error");
    } finally {
      setPaying(false);
    }
  }

  async function payRazorpayTest() {
    setPaying(true);
    setError(null);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "razorpay_order", request_id: request.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Razorpay order creation failed");

      // Dynamically load Razorpay Test Checkout script
      await new Promise<void>((resolve, reject) => {
        if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
          resolve();
          return;
        }
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = () => resolve();
        script.onerror = () =>
          reject(new Error("Could not load Razorpay Checkout SDK."));
        document.body.appendChild(script);
      });

      const RazorpayCtor = (
        window as unknown as {
          Razorpay: new (opts: Record<string, unknown>) => { open: () => void };
        }
      ).Razorpay;

      const rzp = new RazorpayCtor({
        key: json.key_id,
        amount: json.order.amount,
        currency: json.order.currency,
        name: "RoadRescue",
        description: `Roadside Assistance (${request.category_slug.replaceAll("_", " ")})`,
        order_id: json.order.id,
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch("/api/payments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "razorpay_verify",
              request_id: request.id,
              ...resp,
            }),
          });
          const verifyJson = await verifyRes.json();
          if (!verifyRes.ok) {
            setError(verifyJson.error || "Razorpay verification failed");
            return;
          }
          setPaymentOverride(verifyJson.payment);
          setNotice("Razorpay test payment verified and recorded!");
          router.refresh();
        },
        theme: { color: "#2563eb" },
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Razorpay error");
    } finally {
      setPaying(false);
    }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingReview(true);
    setError(null);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request_id: request.id,
          rating,
          comment,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Review submission failed");
      setReviewOverride(json.review);
      setNotice("Thank you for rating your service provider!");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit review");
    } finally {
      setSubmittingReview(false);
    }
  }

  async function submitComplaint(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingComplaint(true);
    setError(null);
    try {
      const res = await fetch("/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request_id: request.id,
          against_provider_id: request.assigned_provider_id,
          subject: complaintSubject,
          description: complaintDesc,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to submit complaint");
      setShowComplaint(false);
      setComplaintSubject("");
      setComplaintDesc("");
      setNotice("Complaint logged for admin review.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Complaint submission error");
    } finally {
      setSubmittingComplaint(false);
    }
  }

  const currentStepIdx = REQUEST_STATUS_STEPS.findIndex(
    (s) => s.key === request.status
  );

  const markers: MapMarker[] = [
    {
      id: "driver",
      lat: request.breakdown_lat,
      lng: request.breakdown_lng,
      label: "Your Breakdown Location",
      color: "red",
    },
  ];
  if (providerLocation) {
    markers.push({
      id: "provider",
      lat: providerLocation.latitude,
      lng: providerLocation.longitude,
      label: `${request.provider?.business_name ?? "Provider"} (${
        providerLocation.is_simulated ? "SIMULATED DEMO GPS" : "Live GPS"
      })`,
      color: "blue",
    });
  }

  const roadDistanceDisplay =
    osrmRoute?.available && osrmRoute.roadDistanceKm != null
      ? osrmRoute.roadDistanceKm
      : request.road_distance_km;
  const etaDisplay =
    osrmRoute?.available && osrmRoute.etaMinutes != null
      ? osrmRoute.etaMinutes
      : request.estimated_eta_minutes;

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

      {/* Header Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900 capitalize">
              {request.category_slug.replaceAll("_", " ")} Request
            </h1>
            <Badge
              variant={
                request.status === "completed"
                  ? "success"
                  : request.status === "cancelled"
                  ? "danger"
                  : "default"
              }
            >
              {request.status.replaceAll("_", " ").toUpperCase()}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Created {formatDateTime(request.created_at)} · ID: {request.id.slice(0, 8)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {["searching", "provider_assigned"].includes(request.status) && (
            <Button
              variant="outline"
              size="sm"
              onClick={retryMatch}
              disabled={retrying}
            >
              {retrying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Retry / Next Provider
            </Button>
          )}
          {!["completed", "cancelled"].includes(request.status) && (
            <Button
              variant="destructive"
              size="sm"
              onClick={cancelRequest}
              disabled={cancelling}
            >
              <XCircle className="h-3.5 w-3.5" />
              Cancel Request
            </Button>
          )}
        </div>
      </div>

      {/* 8-Stage Progress Timeline */}
      {request.status !== "cancelled" && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Clock className="h-4 w-4 text-blue-600" />
              Live Request Tracking Timeline
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2 sm:grid-cols-4 lg:grid-cols-8">
              {REQUEST_STATUS_STEPS.map((step, idx) => {
                const done = currentStepIdx >= idx;
                const current = currentStepIdx === idx;
                return (
                  <div
                    key={step.key}
                    className={`rounded-lg border p-2.5 text-xs transition-colors ${
                      current
                        ? "border-blue-600 bg-blue-50 text-blue-900 font-semibold"
                        : done
                        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                        : "border-slate-200 bg-slate-50 text-slate-400"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span>{idx + 1}</span>
                      {done && <CheckCircle2 className="h-3.5 w-3.5" />}
                    </div>
                    <p className="leading-tight">{step.label}</p>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Map + Assigned Provider Details */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-base flex items-center justify-between">
              <span className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-red-600" />
                Live Assistance Map
              </span>
              {providerLocation?.is_simulated && (
                <Badge variant="warning">SIMULATED DEMO GPS</Badge>
              )}
            </CardTitle>
            <CardDescription>
              {canShareLocation
                ? "Live provider location sharing is active for this request."
                : "Provider live coordinates are shared only after provider acceptance."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DynamicMap
              center={[request.breakdown_lat, request.breakdown_lng]}
              markers={markers}
              routePolyline={osrmRoute?.geometry ?? []}
              heightClassName="h-80"
            />
          </CardContent>
        </Card>

        <div className="lg:col-span-5 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Assigned Service Provider
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {request.provider ? (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900 text-base">
                        {request.provider.business_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {request.provider.operating_area}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                      <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                      {Number(request.provider.rating_avg).toFixed(1)} (
                      {request.provider.total_reviews})
                    </span>
                  </div>

                  <a
                    href={`tel:${request.provider.contact_phone}`}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0a1628] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#112240]"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    Call Provider: {request.provider.contact_phone}
                  </a>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">
                        Geographical (Haversine) Distance:
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatDistanceKm(request.straight_line_distance_km)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">
                        Road Distance (OSRM):
                      </span>
                      <span className="font-semibold text-slate-900">
                        {roadDistanceDisplay != null
                          ? formatDistanceKm(roadDistanceDisplay)
                          : "Unavailable (using straight-line)"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">
                        Estimated Arrival Time:
                      </span>
                      <span className="font-semibold text-blue-700">
                        {etaDisplay != null ? `~${etaDisplay} min` : "—"}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1.5">
                      <span className="text-slate-600 font-medium">
                        {request.final_cost != null
                          ? "Final Service Cost:"
                          : "Estimated Cost:"}
                      </span>
                      <span className="font-bold text-emerald-700 text-sm">
                        {formatCurrencyINR(
                          request.final_cost ?? request.estimated_cost ?? 0
                        )}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                  <Navigation className="h-6 w-6 mx-auto text-blue-500 mb-2" />
                  Searching for the nearest verified available provider within
                  range. Click &quot;Retry / Next Provider&quot; if needed.
                </div>
              )}

              <div className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                <p>
                  <strong className="text-slate-700">Issue:</strong>{" "}
                  {request.problem_description}
                </p>
                {request.vehicle && (
                  <p>
                    <strong className="text-slate-700">Vehicle:</strong>{" "}
                    {request.vehicle.registration_number} ·{" "}
                    {request.vehicle.brand} {request.vehicle.model}
                  </p>
                )}
                {request.breakdown_address && (
                  <p>
                    <strong className="text-slate-700">Address:</strong>{" "}
                    {request.breakdown_address}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Payment & Review (After completion) */}
          {request.status === "completed" && (
            <Card className="border-emerald-300">
              <CardHeader>
                <CardTitle className="text-base">
                  Payment & Service Rating
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {payment?.status === "paid" ? (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 flex items-center justify-between">
                    <span className="font-semibold">
                      Paid via {payment.method.toUpperCase()}
                    </span>
                    <span className="font-bold">
                      {formatCurrencyINR(payment.amount)}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-slate-600">
                      Amount Due:{" "}
                      <strong>
                        {formatCurrencyINR(
                          request.final_cost ?? request.estimated_cost ?? 0
                        )}
                      </strong>
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="success"
                        size="sm"
                        onClick={payCash}
                        disabled={paying}
                      >
                        <Banknote className="h-4 w-4" />
                        Pay Cash
                      </Button>
                      <Button
                        variant="default"
                        size="sm"
                        onClick={payRazorpayTest}
                        disabled={paying}
                      >
                        <CreditCard className="h-4 w-4" />
                        {razorpayConfigured
                          ? "Razorpay (Test)"
                          : "Razorpay (Not Set)"}
                      </Button>
                    </div>
                  </div>
                )}

                {review ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">Your Rating</span>
                      <span className="font-bold text-amber-600">
                        {review.rating} / 5 ★
                      </span>
                    </div>
                    {review.comment && (
                      <p className="text-slate-600">{review.comment}</p>
                    )}
                  </div>
                ) : (
                  <form onSubmit={submitReview} className="space-y-2.5 border-t pt-3">
                    <Label>Rate Service Provider</Label>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRating(n)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                            rating >= n
                              ? "border-amber-400 bg-amber-50 text-amber-700"
                              : "border-slate-200 text-slate-400"
                          }`}
                        >
                          {n}★
                        </button>
                      ))}
                    </div>
                    <Textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Share feedback on response time and workmanship..."
                      className="min-h-[64px]"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      className="w-full"
                      disabled={submittingReview}
                    >
                      {submittingReview && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      Submit Review
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>
          )}

          {/* File Complaint */}
          <div className="text-right">
            <button
              type="button"
              onClick={() => setShowComplaint((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600 cursor-pointer"
            >
              <Flag className="h-3.5 w-3.5" />
              Report an issue / File complaint
            </button>
          </div>

          {showComplaint && (
            <Card className="border-amber-300">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Report Issue to Admin</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={submitComplaint} className="space-y-2.5">
                  <Input
                    required
                    placeholder="Subject (e.g., Overcharging or Delay)"
                    value={complaintSubject}
                    onChange={(e) => setComplaintSubject(e.target.value)}
                  />
                  <Textarea
                    required
                    placeholder="Describe what happened..."
                    value={complaintDesc}
                    onChange={(e) => setComplaintDesc(e.target.value)}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="warning"
                    disabled={submittingComplaint}
                  >
                    Submit Complaint
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
