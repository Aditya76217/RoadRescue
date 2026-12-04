"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  LocateFixed,
  MapPin,
  Upload,
  AlertCircle,
  Loader2,
  ArrowRight,
  Car,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { DynamicMap } from "@/components/map/DynamicMap";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { formatCurrencyINR } from "@/lib/utils";
import type { ServiceCategory, Vehicle } from "@/types/database";

interface Props {
  userId: string;
  categories: ServiceCategory[];
  vehicles: Vehicle[];
  initialCategorySlug?: string;
  supabaseReady: boolean;
}

const DEFAULT_COORDS = { lat: 18.5204, lng: 73.8567 }; // Pune center fallback for manual pin

export function NewRequestClient({
  userId,
  categories,
  vehicles,
  initialCategorySlug,
  supabaseReady,
}: Props) {
  const router = useRouter();
  const defaultVehicle = vehicles.find((v) => v.is_default) ?? vehicles[0];

  const [categorySlug, setCategorySlug] = useState(
    initialCategorySlug && categories.some((c) => c.slug === initialCategorySlug)
      ? initialCategorySlug
      : categories[0]?.slug ?? "mechanic"
  );
  const [vehicleId, setVehicleId] = useState(defaultVehicle?.id ?? "");
  const [problemDescription, setProblemDescription] = useState("");
  const [additionalInstructions, setAdditionalInstructions] = useState("");
  const [lat, setLat] = useState<number>(DEFAULT_COORDS.lat);
  const [lng, setLng] = useState<number>(DEFAULT_COORDS.lng);
  const [gpsSource, setGpsSource] = useState<"default" | "browser" | "manual">("default");
  const [address, setAddress] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCategory = categories.find((c) => c.slug === categorySlug);

  function detectLocation() {
    if (!navigator.geolocation) {
      setError("Browser geolocation is not supported. Click the map to pick your location.");
      return;
    }
    setDetectingGps(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        setGpsSource("browser");
        setDetectingGps(false);
      },
      (geoErr) => {
        setDetectingGps(false);
        setError(
          `Could not auto-detect GPS (${geoErr.message}). Click on the map or enter coordinates manually.`
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (!supabaseReady) {
      setError(
        "Image upload to Supabase Storage requires .env.local Supabase keys. You can still submit your request directly without images."
      );
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const uploaded: string[] = [];

      for (const file of Array.from(files).slice(0, 3 - imageUrls.length)) {
        if (file.size > 5 * 1024 * 1024) {
          throw new Error("Each image must be under 5 MB.");
        }
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${userId}/${Date.now()}-${safeName}`;
        const { error: upErr } = await supabase.storage
          .from("breakdown-images")
          .upload(path, file);

        if (upErr) throw new Error(upErr.message);

        const { data: pub } = supabase.storage
          .from("breakdown-images")
          .getPublicUrl(path);
        uploaded.push(pub.publicUrl);
      }

      setImageUrls((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Image upload failed. You can still submit without images."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category_slug: categorySlug,
          vehicle_id: vehicleId || null,
          problem_description: problemDescription,
          additional_instructions: additionalInstructions || null,
          breakdown_lat: lat,
          breakdown_lng: lng,
          breakdown_address: address || null,
          image_urls: imageUrls,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to submit request");

      router.push(`/driver/requests/${json.request.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request submission failed");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* 1. Service Category */}
      <Card>
        <CardHeader>
          <CardTitle>1. Select Assistance Type</CardTitle>
          <CardDescription>
            Choose the roadside service required. Transparent base + per-km pricing applies.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => {
            const active = categorySlug === cat.slug;
            return (
              <button
                key={cat.slug}
                type="button"
                onClick={() => setCategorySlug(cat.slug)}
                className={`rounded-xl border p-4 text-left transition-all cursor-pointer ${
                  active
                    ? "border-blue-600 bg-blue-50 ring-2 ring-blue-500/30"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-slate-900">
                    {cat.name}
                  </span>
                  <span className="text-xs font-bold text-blue-700">
                    {formatCurrencyINR(cat.base_price)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">{cat.description}</p>
                <p className="mt-2 text-[11px] text-slate-500">
                  + {formatCurrencyINR(cat.per_km_rate)}/km travel estimate
                </p>
              </button>
            );
          })}
        </CardContent>
      </Card>

      {/* 2. Vehicle & Breakdown Details */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>2. Vehicle & Breakdown Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="req-vehicle">Select Vehicle</Label>
              {vehicles.length > 0 ? (
                <Select
                  id="req-vehicle"
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registration_number} — {v.brand} {v.model} ({v.fuel_type})
                    </option>
                  ))}
                  <option value="">Other / Unregistered Vehicle</option>
                </Select>
              ) : (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex items-center gap-2">
                  <Car className="h-4 w-4 shrink-0" />
                  <span>
                    No saved vehicles found. You can still submit this request now.
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="req-desc">Problem Description</Label>
              <Textarea
                id="req-desc"
                required
                minLength={5}
                value={problemDescription}
                onChange={(e) => setProblemDescription(e.target.value)}
                placeholder="e.g., Front-left tyre burst near Wakad flyover, spare jack missing."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="req-notes">Additional Instructions (Optional)</Label>
              <Input
                id="req-notes"
                value={additionalInstructions}
                onChange={(e) => setAdditionalInstructions(e.target.value)}
                placeholder="e.g., Parked on service lane next to Shell petrol pump"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="req-photos">Vehicle Photos (Optional, max 3)</Label>
              <label
                htmlFor="req-photos"
                className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4 text-blue-600" />
                )}
                <span>
                  {uploading
                    ? "Uploading to Supabase Storage..."
                    : `Upload vehicle/damage images (${imageUrls.length}/3)`}
                </span>
                <input
                  id="req-photos"
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploading || imageUrls.length >= 3}
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
              {imageUrls.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {imageUrls.map((url, idx) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 underline"
                    >
                      Image {idx + 1}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 3. Breakdown GPS Location & Map Pin */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>3. Breakdown GPS Location</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={detectLocation}
                disabled={detectingGps}
              >
                {detectingGps ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LocateFixed className="h-3.5 w-3.5 text-blue-600" />
                )}
                Detect My GPS
              </Button>
            </CardTitle>
            <CardDescription>
              Use Browser GPS or click anywhere on the OpenStreetMap below to pin your exact spot.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <DynamicMap
              center={[lat, lng]}
              zoom={14}
              markers={[
                {
                  id: "breakdown",
                  lat,
                  lng,
                  label: "Breakdown Location Pin",
                  color: "red",
                },
              ]}
              onMapClick={(clickLat, clickLng) => {
                setLat(Number(clickLat.toFixed(6)));
                setLng(Number(clickLng.toFixed(6)));
                setGpsSource("manual");
              }}
              heightClassName="h-56"
            />

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="lat">Latitude</Label>
                <Input
                  id="lat"
                  type="number"
                  step="any"
                  required
                  value={lat}
                  onChange={(e) => {
                    setLat(Number(e.target.value));
                    setGpsSource("manual");
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lng">Longitude</Label>
                <Input
                  id="lng"
                  type="number"
                  step="any"
                  required
                  value={lng}
                  onChange={(e) => {
                    setLng(Number(e.target.value));
                    setGpsSource("manual");
                  }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="addr">Landmark / Highway Address</Label>
              <Input
                id="addr"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g., NH-48 Mumbai-Pune Expressway, KM 42"
              />
            </div>

            <p className="text-[11px] text-slate-500 flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-blue-600" />
              Location source:{" "}
              {gpsSource === "browser"
                ? "Detected via Browser Geolocation API"
                : gpsSource === "manual"
                ? "Manually selected on map / coordinates"
                : "Default reference pin — please click Detect My GPS or tap the map"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Submit Bar */}
      <Card className="border-blue-200 bg-blue-50/70">
        <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {selectedCategory?.name} · Base Estimate:{" "}
              {formatCurrencyINR(selectedCategory?.base_price ?? 499)}
            </p>
            <p className="text-xs text-slate-600">
              Final estimate updates automatically once the nearest verified provider is matched.
            </p>
          </div>
          <Button type="submit" size="lg" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Dispatching Nearest Provider...
              </>
            ) : (
              <>
                Find Nearest Verified Provider
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </CardContent>
      </Card>
    </form>
  );
}
