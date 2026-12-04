"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldAlert,
  PhoneCall,
  LocateFixed,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  MessageSquare,
  ShieldCheck,
} from "lucide-react";
import { DynamicMap } from "@/components/map/DynamicMap";
import {
  INDIA_HELPLINES,
  ROADSIDE_SAFETY_INSTRUCTIONS,
} from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Textarea } from "@/components/ui/input";
import { formatDateTime } from "@/lib/utils";
import type { EmergencyAlert, Profile, TrustedContact } from "@/types/database";

interface Props {
  profile: Profile | null;
  contacts: TrustedContact[];
  initialAlerts: EmergencyAlert[];
}

export function SosClient({ profile, contacts, initialAlerts }: Props) {
  const router = useRouter();
  const [lat, setLat] = useState(18.5204);
  const [lng, setLng] = useState(73.8567);
  const [addressHint, setAddressHint] = useState("");
  const [notes, setNotes] = useState("");
  const [detectingGps, setDetectingGps] = useState(false);
  const [triggering, setTriggering] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [smsStatus, setSmsStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function detectGps() {
    if (!navigator.geolocation) {
      setError("Geolocation is unavailable in this browser. Tap the map to set location.");
      return;
    }
    setDetectingGps(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        setDetectingGps(false);
      },
      (geoErr) => {
        setDetectingGps(false);
        setError(`GPS detection failed (${geoErr.message}). Pin your location on the map.`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function triggerSos() {
    setTriggering(true);
    setError(null);
    setSmsStatus(null);
    try {
      const res = await fetch("/api/sos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude: lat,
          longitude: lng,
          address_hint: addressHint || null,
          notes: notes || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to trigger SOS alert");
      setSmsStatus(json.sms?.statusMessage ?? "SOS alert recorded.");
      setNotes("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "SOS request error");
    } finally {
      setTriggering(false);
    }
  }

  async function resolveAlert(alertId: string) {
    setResolvingId(alertId);
    try {
      const res = await fetch("/api/sos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alert_id: alertId }),
      });
      if (res.ok) router.refresh();
    } finally {
      setResolvingId(null);
    }
  }

  const osmLink = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`;

  return (
    <div className="space-y-6">
      {/* Direct India Emergency Helplines */}
      <div className="rounded-2xl border border-red-300 bg-red-950 text-white p-6 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-red-600/30 border border-red-400/40 px-3 py-1 text-xs font-semibold text-red-200">
              <ShieldAlert className="h-3.5 w-3.5" />
              RoadRescue SOS & Highway Safety
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold">
              Emergency Roadside Assistance
            </h1>
            <p className="text-xs sm:text-sm text-red-100/90 max-w-2xl">
              Triggering SOS logs your GPS coordinates and notifies your saved
              trusted contacts. RoadRescue does <strong>not</strong> automatically
              dispatch police or ambulances—please call 112 or 1033 directly
              using the buttons right here.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <a
              href={`tel:${INDIA_HELPLINES.emergency.number}`}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3.5 text-sm font-bold text-white shadow hover:bg-red-500"
            >
              <PhoneCall className="h-4 w-4" />
              Call 112 (Emergency)
            </a>
            <a
              href={`tel:${INDIA_HELPLINES.nhai.number}`}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3.5 text-sm font-bold text-slate-950 shadow hover:bg-amber-400"
            >
              <PhoneCall className="h-4 w-4" />
              Call 1033 (NHAI Highway)
            </a>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {smsStatus && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{smsStatus}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Emergency Location & SOS Trigger */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Emergency GPS Location</span>
              <Button variant="outline" size="sm" onClick={detectGps} disabled={detectingGps}>
                {detectingGps ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LocateFixed className="h-3.5 w-3.5 text-red-600" />
                )}
                Detect Current GPS
              </Button>
            </CardTitle>
            <CardDescription>
              Coordinates: <span className="font-mono font-semibold">{lat}, {lng}</span>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <DynamicMap
              center={[lat, lng]}
              zoom={15}
              markers={[
                {
                  id: "sos-pin",
                  lat,
                  lng,
                  label: "Emergency Location",
                  color: "red",
                },
              ]}
              onMapClick={(clickLat, clickLng) => {
                setLat(Number(clickLat.toFixed(6)));
                setLng(Number(clickLng.toFixed(6)));
              }}
              heightClassName="h-64"
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="sos-addr">Highway / Landmark Hint</Label>
                <Input
                  id="sos-addr"
                  value={addressHint}
                  onChange={(e) => setAddressHint(e.target.value)}
                  placeholder="e.g., Near Lonavala Exit, NH-48"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sos-notes">Emergency Notes</Label>
                <Textarea
                  id="sos-notes"
                  className="min-h-[40px]"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Dark highway stretch, 2 passengers"
                />
              </div>
            </div>

            {profile ? (
              <Button
                variant="destructive"
                size="lg"
                className="w-full"
                onClick={triggerSos}
                disabled={triggering}
              >
                {triggering ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldAlert className="h-4 w-4" />
                )}
                Log Emergency SOS & Alert Trusted Contacts
              </Button>
            ) : (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-center justify-between gap-3">
                <span>
                  Sign in to record an SOS incident in the database and notify your saved trusted contacts.
                </span>
                <Link
                  href="/login"
                  className="shrink-0 rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Sign In
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Trusted Contacts & Safety Instructions */}
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Trusted Emergency Contacts ({contacts.length})
              </CardTitle>
              <CardDescription>
                Quick call or send pre-filled GPS SMS directly from your device.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {contacts.length === 0 ? (
                <div className="text-xs text-slate-500">
                  No trusted contacts saved.{" "}
                  {profile && (
                    <Link
                      href="/driver/vehicles"
                      className="font-semibold text-blue-600 hover:underline"
                    >
                      Add contacts in Driver Profile →
                    </Link>
                  )}
                </div>
              ) : (
                contacts.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{c.name}</p>
                      <p className="text-slate-500">
                        {c.phone} {c.relationship ? `· ${c.relationship}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <a
                        href={`tel:${c.phone}`}
                        className="rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                      >
                        Call
                      </a>
                      <a
                        href={`sms:${c.phone}?body=${encodeURIComponent(
                          `SOS Emergency! My vehicle broke down at ${lat}, ${lng}. Map: ${osmLink}`
                        )}`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        <MessageSquare className="h-3 w-3" />
                        SMS
                      </a>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Roadside Safety Instructions
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="list-decimal pl-4 space-y-2 text-xs text-slate-700">
                {ROADSIDE_SAFETY_INSTRUCTIONS.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Logged SOS History */}
      {initialAlerts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Your Emergency SOS Records ({initialAlerts.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {initialAlerts.map((a) => (
              <div
                key={a.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-slate-200 p-3.5 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant={a.status === "active" ? "danger" : "success"}>
                      {a.status.toUpperCase()}
                    </Badge>
                    <span className="font-mono font-semibold text-slate-800">
                      {a.latitude.toFixed(5)}, {a.longitude.toFixed(5)}
                    </span>
                    <span className="text-slate-500">
                      {formatDateTime(a.created_at)}
                    </span>
                  </div>
                  {(a.address_hint || a.notes) && (
                    <p className="text-slate-600 mt-1">
                      {a.address_hint} {a.notes ? `· ${a.notes}` : ""}
                    </p>
                  )}
                </div>
                {a.status === "active" && (
                  <Button
                    size="sm"
                    variant="success"
                    disabled={resolvingId === a.id}
                    onClick={() => resolveAlert(a.id)}
                  >
                    Mark Safe / Resolve
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

