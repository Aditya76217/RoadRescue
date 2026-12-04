"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Play,
  ShieldAlert,
  Navigation,
  LogIn,
  AlertTriangle,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  rankEligibleProviders,
  type ProviderCandidate,
} from "@/lib/geo/haversine";
import { DynamicMap, type MapMarker } from "@/components/map/DynamicMap";
import { SERVICE_CATEGORIES } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/input";

const DEMO_ACCOUNTS = [
  {
    role: "Driver",
    email: "driver.demo@roadrescue.local",
    password: "DemoDriver!123",
    desc: "Pre-seeded with Tata Harrier (MH12RR2026), trusted contact, and sample completed request.",
    dest: "/driver",
  },
  {
    role: "Verified Provider #1",
    email: "provider1.demo@roadrescue.local",
    password: "DemoProvider!123",
    desc: "Express Highway Auto Rescue (Baner/Wakad) — Mechanic, Tyre, Battery, Minor Repair.",
    dest: "/provider",
  },
  {
    role: "Verified Provider #2",
    email: "provider2.demo@roadrescue.local",
    password: "DemoProvider!123",
    desc: "Deccan Towing & Battery Hub (Shivajinagar) — Towing, Battery, Fuel, Mechanic.",
    dest: "/provider",
  },
  {
    role: "Pending Provider",
    email: "pending.provider@roadrescue.local",
    password: "DemoProvider!123",
    desc: "Unverified provider for testing Admin verification gating.",
    dest: "/provider",
  },
  {
    role: "Admin",
    email: "admin.demo@roadrescue.local",
    password: "DemoAdmin!123",
    desc: "Operations administrator for verification, live map monitoring, complaints & CSV reports.",
    dest: "/admin",
  },
];

const INITIAL_SIM_PROVIDERS: ProviderCandidate[] = [
  {
    providerId: "sim-1",
    businessName: "Express Highway Auto Rescue",
    latitude: 18.5679,
    longitude: 73.7712,
    ratingAvg: 4.85,
    completedJobs: 48,
    serviceRadiusKm: 30,
    verificationStatus: "verified",
    isAvailable: true,
    offeredCategories: ["mechanic", "tyre_repair", "battery", "minor_repair"],
  },
  {
    providerId: "sim-2",
    businessName: "Deccan Towing & Battery Hub",
    latitude: 18.5308,
    longitude: 73.8475,
    ratingAvg: 4.92,
    completedJobs: 37,
    serviceRadiusKm: 35,
    verificationStatus: "verified",
    isAvailable: true,
    offeredCategories: ["towing", "battery", "fuel_delivery", "mechanic"],
  },
  {
    providerId: "sim-pending",
    businessName: "Katraj Unverified Garage (Excluded)",
    latitude: 18.555,
    longitude: 73.78,
    ratingAvg: 5.0,
    completedJobs: 0,
    serviceRadiusKm: 20,
    verificationStatus: "pending",
    isAvailable: true,
    offeredCategories: ["mechanic", "tyre_repair"],
  },
];

export function DemoModeClient({ supabaseReady }: { supabaseReady: boolean }) {
  const router = useRouter();
  const [signingEmail, setSigningEmail] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Interactive local Haversine + simulated GPS preview
  const [simCategory, setSimCategory] = useState("mechanic");
  const [driverCoords, setDriverCoords] = useState({ lat: 18.559, lng: 73.7868 });
  const [rejectedIds, setRejectedIds] = useState<string[]>([]);
  const [simProgress, setSimProgress] = useState(0);

  const ranked = rankEligibleProviders(
    { latitude: driverCoords.lat, longitude: driverCoords.lng },
    simCategory,
    INITIAL_SIM_PROVIDERS,
    rejectedIds
  );
  const matched = ranked[0] ?? null;
  const matchedProviderObj = INITIAL_SIM_PROVIDERS.find(
    (p) => p.providerId === matched?.providerId
  );

  const simProvLat = matchedProviderObj
    ? matchedProviderObj.latitude +
      (driverCoords.lat - matchedProviderObj.latitude) * simProgress
    : null;
  const simProvLng = matchedProviderObj
    ? matchedProviderObj.longitude +
      (driverCoords.lng - matchedProviderObj.longitude) * simProgress
    : null;

  async function oneClickDemoSignIn(
    email: string,
    password: string,
    dest: string
  ) {
    setSigningEmail(email);
    setAuthError(null);
    try {
      if (!supabaseReady) {
        const res = await fetch("/api/auth/demo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Demo sign-in failed");
        router.push(json.redirectTo || dest);
        router.refresh();
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw new Error(error.message);
      router.push(dest);
      router.refresh();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? `${err.message}`
          : "Demo sign-in failed"
      );
    } finally {
      setSigningEmail(null);
    }
  }

  async function resetLocalDemo() {
    await fetch("/api/auth/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset" }),
    });
    setRejectedIds([]);
    setSimProgress(0);
    router.refresh();
  }

  const markers: MapMarker[] = [
    {
      id: "sim-driver",
      lat: driverCoords.lat,
      lng: driverCoords.lng,
      label: "Simulated Breakdown Pin (Tap map to move)",
      color: "red",
    },
  ];
  if (simProvLat != null && simProvLng != null && matchedProviderObj) {
    markers.push({
      id: "sim-prov",
      lat: simProvLat,
      lng: simProvLng,
      label: `${matchedProviderObj.businessName} (SIMULATED DEMO GPS)`,
      color: "blue",
    });
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold">
                  DEMO MODE — Testing & Evaluation Environment
                </h1>
                <Badge variant="warning">NON-PRODUCTION</Badge>
              </div>
              <p className="text-xs text-amber-900 mt-1">
                Simulated GPS movement in Demo Mode is explicitly marked{" "}
                <strong>SIMULATED DEMO GPS</strong> and never presented as live
                hardware telemetry.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!supabaseReady && (
              <Button size="sm" variant="outline" onClick={resetLocalDemo}>
                Reset Demo DB
              </Button>
            )}
            {!supabaseReady && (
              <Link
                href="/setup"
                className="shrink-0 rounded-lg bg-amber-900 px-3 py-2 text-xs font-semibold text-white"
              >
                Setup Supabase Keys
              </Link>
            )}
          </div>
        </div>
      </div>

      {authError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {authError}
        </div>
      )}

      {/* Seeded Demo Accounts */}
      <Card>
        <CardHeader>
          <CardTitle>Seeded Demo Accounts</CardTitle>
          <CardDescription>
            Run <code className="rounded bg-slate-100 px-1.5 py-0.5">npm run seed:demo</code>{" "}
            after running SQL migrations to provision these accounts in Supabase Auth.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {DEMO_ACCOUNTS.map((acc) => (
            <div
              key={acc.email}
              className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Badge variant="navy">{acc.role}</Badge>
                </div>
                <p className="text-xs font-mono text-slate-800 pt-1">
                  Email: <strong>{acc.email}</strong>
                </p>
                <p className="text-xs font-mono text-slate-600">
                  Pass: <strong>{acc.password}</strong>
                </p>
                <p className="text-xs text-slate-500 pt-1">{acc.desc}</p>
              </div>
              <Button
                size="sm"
                disabled={signingEmail === acc.email}
                onClick={() =>
                  oneClickDemoSignIn(acc.email, acc.password, acc.dest)
                }
              >
                {signingEmail === acc.email ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogIn className="h-3.5 w-3.5" />
                )}
                Sign In as {acc.role}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Interactive Haversine + Simulated GPS Sandbox */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Navigation className="h-5 w-5 text-blue-600" />
                Interactive Matching & Simulated GPS Preview
              </CardTitle>
              <CardDescription>
                Runs the real Haversine matching engine against demo provider
                coordinates. Tap anywhere on the map to relocate the breakdown pin.
              </CardDescription>
            </div>
            <Badge variant="warning">SIMULATED DEMO GPS</Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Service Category
              </label>
              <Select
                value={simCategory}
                onChange={(e) => {
                  setSimCategory(e.target.value);
                  setRejectedIds([]);
                  setSimProgress(0);
                }}
              >
                {SERVICE_CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>

            {matched ? (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-blue-900">
                    Best Match: {matched.businessName}
                  </span>
                  <Badge variant="success">Verified</Badge>
                </div>
                <p className="text-slate-700">
                  Haversine Distance:{" "}
                  <strong>{matched.haversineDistanceKm} km</strong> · Rating:{" "}
                  <strong>{matched.ratingAvg} ★</strong> · Score:{" "}
                  <strong>{matched.matchScore}</strong>
                </p>
                <p className="text-slate-600">
                  Simulated En-Route Progress:{" "}
                  <strong>{Math.round(simProgress * 100)}%</strong>
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button
                    size="sm"
                    onClick={() =>
                      setSimProgress((p) => Math.min(1, Number((p + 0.25).toFixed(2))))
                    }
                    disabled={simProgress >= 1}
                  >
                    <Play className="h-3.5 w-3.5" />
                    Step Simulated GPS (+25%)
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      setRejectedIds((prev) => [...prev, matched.providerId]);
                      setSimProgress(0);
                    }}
                  >
                    Simulate Reject & Failover
                  </Button>
                </div>
                {simProgress >= 1 && (
                  <p className="inline-flex items-center gap-1 text-emerald-700 font-semibold pt-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Simulated provider arrived at breakdown pin!
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-2">
                <p className="font-semibold">
                  No remaining verified providers for this category/reject list.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setRejectedIds([]);
                    setSimProgress(0);
                  }}
                >
                  Reset Failover Demo
                </Button>
              </div>
            )}

            <Link
              href="/sos"
              className="inline-flex items-center gap-2 text-xs font-semibold text-red-600 hover:underline"
            >
              <ShieldAlert className="h-4 w-4" />
              Test SOS & India 112 / NHAI 1033 Module →
            </Link>
          </div>

          <div className="lg:col-span-7">
            <DynamicMap
              center={[driverCoords.lat, driverCoords.lng]}
              markers={markers}
              onMapClick={(lat, lng) => {
                setDriverCoords({
                  lat: Number(lat.toFixed(5)),
                  lng: Number(lng.toFixed(5)),
                });
                setSimProgress(0);
              }}
              heightClassName="h-72"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
