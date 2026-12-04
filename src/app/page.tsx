import Link from "next/link";
import {
  ShieldAlert,
  Wrench,
  Truck,
  CircleDot,
  BatteryCharging,
  Fuel,
  Settings2,
  MapPin,
  Clock,
  CheckCircle2,
  PhoneCall,
  ArrowRight,
  Radio,
} from "lucide-react";
import { SERVICE_CATEGORIES, INDIA_HELPLINES } from "@/lib/constants";
import { isSupabaseConfigured, isDemoModeEnabled } from "@/lib/env";

const ICON_MAP = {
  Wrench,
  Truck,
  CircleDot,
  BatteryCharging,
  Fuel,
  Settings2,
};

export default function HomePage() {
  const supabaseReady = isSupabaseConfigured();
  const demoEnabled = isDemoModeEnabled();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0a1628] text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight">RoadRescue</span>
              <span className="ml-2 hidden rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-300 sm:inline">
                Smart Roadside
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/sos"
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 transition-colors"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              SOS
            </Link>
            <Link
              href="/login"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-200 hover:bg-white/10 transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-blue-500 transition-colors"
            >
              Get Started
            </Link>
          </nav>
        </div>
      </header>

      {/* Configuration / Demo Sandbox Notice when Supabase env vars are missing */}
      {!supabaseReady && (
        <div className="border-b border-amber-300 bg-amber-50 px-4 py-3 text-amber-950">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
            <div className="text-sm">
              <strong className="font-semibold">
                {demoEnabled ? "Local Demo Mode Active:" : "Setup Required:"}
              </strong>{" "}
              Supabase environment variables are not set in{" "}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">
                .env.local
              </code>
              .{" "}
              {demoEnabled
                ? "You can test all Driver, Provider, Admin & SOS workflows immediately in the Demo Sandbox, or configure Supabase Cloud for live PostgreSQL & Realtime."
                : "Add your Supabase URL and keys to enable persistence."}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {demoEnabled && (
                <Link
                  href="/demo"
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Launch Demo Accounts
                </Link>
              )}
              <Link
                href="/setup"
                className="rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
              >
                Setup Guide
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-[#0a1628] text-white">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(37,99,235,0.28),_transparent_55%)]" />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3.5 py-1 text-xs font-medium text-blue-200">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Real-Time Verified Roadside Dispatch Platform
              </div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-5xl lg:text-[3.25rem] lg:leading-[1.12]">
                Stranded on the road?{" "}
                <span className="text-blue-400">
                  Verified help dispatched in minutes.
                </span>
              </h1>
              <p className="max-w-2xl text-base text-slate-300 sm:text-lg leading-relaxed">
                RoadRescue connects stranded drivers with nearby admin-verified
                mechanics, towing trucks, tyre technicians, battery teams, and
                emergency fuel providers using Haversine proximity matching and
                live OpenStreetMap tracking.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/driver"
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 hover:bg-blue-500 transition-colors"
                >
                  Request Roadside Help
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/provider"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-white/5 px-5 py-3.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
                >
                  Provider Portal
                </Link>
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-3.5 text-sm font-medium text-slate-300 hover:bg-white/5 transition-colors"
                >
                  Admin Console
                </Link>
              </div>

              {demoEnabled && (
                <div className="pt-2">
                  <Link
                    href="/demo"
                    className="inline-flex items-center gap-2 text-xs font-medium text-blue-300 hover:text-blue-200 underline underline-offset-4"
                  >
                    Explore Interactive Demo Mode & Seeded Accounts
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>

            {/* Live Workflow Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-slate-700/80 bg-[#112240]/90 p-6 shadow-2xl space-y-5">
                <div className="flex items-center justify-between border-b border-slate-700 pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                      Emergency & Dispatch
                    </p>
                    <h2 className="text-lg font-bold text-white">
                      How RoadRescue Works
                    </h2>
                  </div>
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                    24x7 Ready
                  </span>
                </div>

                <ul className="space-y-4 text-sm">
                  <li className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600/30 text-blue-300">
                      <MapPin className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-semibold text-white">
                        1. GPS Pin & Breakdown Details
                      </p>
                      <p className="text-slate-300 text-xs">
                        Auto-detect GPS or drop a map pin with vehicle and fault
                        details.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600/30 text-blue-300">
                      <Clock className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-semibold text-white">
                        2. Haversine + Rating Smart Match
                      </p>
                      <p className="text-slate-300 text-xs">
                        Atomically assigns the nearest verified available
                        provider with automatic failover on rejection.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-semibold text-white">
                        3. Live OSRM Tracking & Transparent Pay
                      </p>
                      <p className="text-slate-300 text-xs">
                        Track arrival on OpenStreetMap, pay via Razorpay test
                        mode or cash, and rate service.
                      </p>
                    </div>
                  </li>
                </ul>

                <div className="rounded-xl border border-red-500/30 bg-red-950/40 p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <PhoneCall className="h-4 w-4 text-red-400 shrink-0" />
                    <div className="text-xs">
                      <p className="font-semibold text-red-200">
                        Life-threatening emergency?
                      </p>
                      <p className="text-red-300/90">
                        Call {INDIA_HELPLINES.emergency.number} or NHAI{" "}
                        {INDIA_HELPLINES.nhai.number} directly.
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/sos"
                    className="shrink-0 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                  >
                    SOS Panel
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Service Categories */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 w-full">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              Roadside Services
            </p>
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
              Six specialized breakdown responses
            </h2>
          </div>
          <p className="text-sm text-slate-600 max-w-md">
            Transparent base charges + distance estimates shown upfront before
            dispatch.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICE_CATEGORIES.map((cat) => {
            const Icon = ICON_MAP[cat.icon];
            return (
              <div
                key={cat.slug}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-blue-300 transition-colors"
              >
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    From ₹{cat.basePrice}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-900">
                  {cat.name}
                </h3>
                <p className="mt-1 text-sm text-slate-600">{cat.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Role Cards */}
      <section className="border-t border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold text-slate-900 mb-6">
            Three role-based experiences
          </h2>
          <div className="grid gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 p-6 space-y-3">
              <span className="inline-block rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                Driver App
              </span>
              <h3 className="text-lg font-semibold text-slate-900">
                Stranded Motorists
              </h3>
              <p className="text-sm text-slate-600">
                Register vehicles, trigger breakdown requests with GPS, track
                mechanics live, trigger SOS, and pay transparently.
              </p>
              <Link
                href="/driver"
                className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700"
              >
                Open Driver Dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="rounded-xl border border-slate-200 p-6 space-y-3">
              <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                Provider App
              </span>
              <h3 className="text-lg font-semibold text-slate-900">
                Verified Mechanics & Towing
              </h3>
              <p className="text-sm text-slate-600">
                Toggle availability, receive matched jobs, navigate via OSRM
                directions, update job progress, and monitor earnings.
              </p>
              <Link
                href="/provider"
                className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700"
              >
                Open Provider Console <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="rounded-xl border border-slate-200 p-6 space-y-3">
              <span className="inline-block rounded-full bg-[#0a1628] px-2.5 py-0.5 text-xs font-semibold text-white">
                Admin Console
              </span>
              <h3 className="text-lg font-semibold text-slate-900">
                Operations & Verification
              </h3>
              <p className="text-sm text-slate-600">
                Verify providers, monitor live requests & SOS alerts, manage
                categories, resolve complaints, and export reports.
              </p>
              <Link
                href="/admin"
                className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700"
              >
                Open Admin Dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="mt-auto border-t border-slate-200 bg-slate-100 py-6 text-center text-xs text-slate-600">
        RoadRescue – Smart Roadside Assistance Platform · Built with Next.js,
        Supabase, Leaflet & OpenStreetMap
      </footer>
    </div>
  );
}
