"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Car,
  Plus,
  Trash2,
  Star,
  User,
  Users,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { VEHICLE_TYPES, FUEL_TYPES } from "@/lib/constants";
import type { Profile, TrustedContact, Vehicle } from "@/types/database";

interface Props {
  initialProfile: Profile;
  initialVehicles: Vehicle[];
  initialContacts: TrustedContact[];
}

export function VehiclesAndContactsClient({
  initialProfile,
  initialVehicles,
  initialContacts,
}: Props) {
  const router = useRouter();
  const [profile, setProfile] = useState(initialProfile);
  const [vehicles, setVehicles] = useState(initialVehicles);
  const [contacts, setContacts] = useState(initialContacts);

  // Profile form state
  const [fullName, setFullName] = useState(initialProfile.full_name);
  const [phone, setPhone] = useState(initialProfile.phone ?? "");
  const [city, setCity] = useState(initialProfile.city ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  // Vehicle form state
  const [regNo, setRegNo] = useState("");
  const [vehicleType, setVehicleType] = useState<string>(VEHICLE_TYPES[0]);
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [fuelType, setFuelType] = useState<string>(FUEL_TYPES[0]);
  const [year, setYear] = useState("");
  const [color, setColor] = useState("");
  const [isDefault, setIsDefault] = useState(initialVehicles.length === 0);
  const [savingVehicle, setSavingVehicle] = useState(false);

  // Contact form state
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactRel, setContactRel] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [savingContact, setSavingContact] = useState(false);

  const [error, setError] = useState<string | null>(null);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setError(null);
    setProfileMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: fullName, phone, city }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update profile");
      setProfile(json.profile);
      setProfileMsg("Profile saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error saving profile");
    } finally {
      setSavingProfile(false);
    }
  }

  async function addVehicle(e: React.FormEvent) {
    e.preventDefault();
    setSavingVehicle(true);
    setError(null);
    try {
      const res = await fetch("/api/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registration_number: regNo,
          vehicle_type: vehicleType,
          brand,
          model,
          fuel_type: fuelType,
          year: year ? Number(year) : null,
          color: color || null,
          is_default: isDefault,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to register vehicle");
      setVehicles((prev) =>
        isDefault
          ? [json.vehicle, ...prev.map((v) => ({ ...v, is_default: false }))]
          : [json.vehicle, ...prev]
      );
      setRegNo("");
      setBrand("");
      setModel("");
      setYear("");
      setColor("");
      setIsDefault(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error registering vehicle");
    } finally {
      setSavingVehicle(false);
    }
  }

  async function setDefaultVehicle(id: string) {
    setError(null);
    const res = await fetch(`/api/vehicles/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_default: true }),
    });
    if (res.ok) {
      setVehicles((prev) =>
        prev.map((v) => ({ ...v, is_default: v.id === id }))
      );
    }
  }

  async function deleteVehicle(id: string) {
    setError(null);
    const res = await fetch(`/api/vehicles/${id}`, { method: "DELETE" });
    if (res.ok) {
      setVehicles((prev) => prev.filter((v) => v.id !== id));
    }
  }

  async function addContact(e: React.FormEvent) {
    e.preventDefault();
    setSavingContact(true);
    setError(null);
    try {
      const res = await fetch("/api/trusted-contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: contactName,
          phone: contactPhone,
          relationship: contactRel,
          email: contactEmail,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add trusted contact");
      setContacts((prev) => [json.contact, ...prev]);
      setContactName("");
      setContactPhone("");
      setContactRel("");
      setContactEmail("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error adding contact");
    } finally {
      setSavingContact(false);
    }
  }

  async function deleteContact(id: string) {
    const res = await fetch(`/api/trusted-contacts/${id}`, { method: "DELETE" });
    if (res.ok) {
      setContacts((prev) => prev.filter((c) => c.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Driver Profile */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5 text-blue-600" />
            Driver Profile
          </CardTitle>
          <CardDescription>
            Contact information shared only with your assigned verified provider during active help.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="p-name">Full Name</Label>
              <Input
                id="p-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-phone">Mobile Number</Label>
              <Input
                id="p-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-city">Primary City</Label>
              <Input
                id="p-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Pune"
              />
            </div>
            <div className="sm:col-span-3 flex items-center justify-between pt-1">
              <div className="text-xs text-slate-500">
                Email: <span className="font-medium text-slate-700">{profile.email}</span>
              </div>
              <div className="flex items-center gap-3">
                {profileMsg && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {profileMsg}
                  </span>
                )}
                <Button type="submit" disabled={savingProfile}>
                  {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Profile
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Vehicles Management */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-blue-600" />
              Register Vehicle
            </CardTitle>
            <CardDescription>
              Add vehicles for faster roadside breakdown requests.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={addVehicle} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="v-reg">Registration Number</Label>
                <Input
                  id="v-reg"
                  required
                  value={regNo}
                  onChange={(e) => setRegNo(e.target.value)}
                  placeholder="MH12AB1234"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="v-type">Vehicle Type</Label>
                  <Select
                    id="v-type"
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                  >
                    {VEHICLE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="v-fuel">Fuel Type</Label>
                  <Select
                    id="v-fuel"
                    value={fuelType}
                    onChange={(e) => setFuelType(e.target.value)}
                  >
                    {FUEL_TYPES.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="v-brand">Brand</Label>
                  <Input
                    id="v-brand"
                    required
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="Hyundai"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="v-model">Model</Label>
                  <Input
                    id="v-model"
                    required
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="Creta"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="v-year">Year (Optional)</Label>
                  <Input
                    id="v-year"
                    type="number"
                    min={1950}
                    max={2100}
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    placeholder="2022"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="v-color">Color (Optional)</Label>
                  <Input
                    id="v-color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    placeholder="White"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Set as default vehicle for emergency requests
              </label>

              <Button type="submit" className="w-full" disabled={savingVehicle}>
                {savingVehicle && <Loader2 className="h-4 w-4 animate-spin" />}
                Add Vehicle
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Car className="h-5 w-5 text-blue-600" />
              Your Registered Vehicles ({vehicles.length})
            </CardTitle>
            <CardDescription>
              Select a default vehicle or remove sold vehicles.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {vehicles.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                No vehicles registered yet. Add your primary vehicle on the left.
              </div>
            ) : (
              <div className="space-y-3">
                {vehicles.map((v) => (
                  <div
                    key={v.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {v.registration_number}
                        </span>
                        {v.is_default && (
                          <Badge variant="success">Default</Badge>
                        )}
                        <Badge variant="neutral">{v.vehicle_type}</Badge>
                        <Badge variant="default">{v.fuel_type}</Badge>
                      </div>
                      <p className="text-sm text-slate-600 mt-1">
                        {v.brand} {v.model}
                        {v.year ? ` (${v.year})` : ""}
                        {v.color ? ` · ${v.color}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {!v.is_default && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setDefaultVehicle(v.id)}
                        >
                          <Star className="h-3.5 w-3.5" />
                          Make Default
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => deleteVehicle(v.id)}
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Trusted SOS Contacts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-red-600" />
              Add Trusted SOS Contact
            </CardTitle>
            <CardDescription>
              Notified when you trigger the SOS emergency button.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={addContact} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="c-name">Contact Name</Label>
                <Input
                  id="c-name"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Priya Sharma"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="c-phone">Phone Number</Label>
                  <Input
                    id="c-phone"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+91 98200 12345"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="c-rel">Relationship</Label>
                  <Input
                    id="c-rel"
                    value={contactRel}
                    onChange={(e) => setContactRel(e.target.value)}
                    placeholder="Spouse / Parent"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c-email">Email (Optional)</Label>
                <Input
                  id="c-email"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="contact@example.com"
                />
              </div>
              <Button
                type="submit"
                variant="navy"
                className="w-full"
                disabled={savingContact}
              >
                {savingContact && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Trusted Contact
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Trusted Contacts ({contacts.length})</CardTitle>
            <CardDescription>
              Emergency records link these contacts when SOS is activated.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {contacts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                No trusted contacts added yet. Add at least one emergency contact.
              </div>
            ) : (
              <div className="space-y-2.5">
                {contacts.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900">
                          {c.name}
                        </span>
                        {c.relationship && (
                          <Badge variant="neutral">{c.relationship}</Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {c.phone} {c.email ? `· ${c.email}` : ""}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteContact(c.id)}
                      className="text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
