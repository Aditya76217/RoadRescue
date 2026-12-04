import Link from "next/link";
import { CheckCircle2, AlertTriangle, Database, KeyRound, Terminal } from "lucide-react";
import {
  isSupabaseConfigured,
  isServiceRoleConfigured,
  isRazorpayConfigured,
  isSmsConfigured,
} from "@/lib/env";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default function SetupPage() {
  const supabaseReady = isSupabaseConfigured();
  const serviceRoleReady = isServiceRoleConfigured();
  const razorpayReady = isRazorpayConfigured();
  const smsReady = isSmsConfigured();

  const checks = [
    {
      name: "Supabase Public URL & Anon Key",
      ok: supabaseReady,
      required: true,
      keys: "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY",
      hint: "Required for authentication, database queries, Storage, and Realtime.",
    },
    {
      name: "Supabase Service Role Key",
      ok: serviceRoleReady,
      required: true,
      keys: "SUPABASE_SERVICE_ROLE_KEY",
      hint: "Required on server for atomic provider matching RPCs, admin actions, and demo seeding.",
    },
    {
      name: "Razorpay Test Mode Keys",
      ok: razorpayReady,
      required: false,
      keys: "NEXT_PUBLIC_RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET",
      hint: "Optional. Cash payments work out of the box; add test keys for Razorpay Checkout.",
    },
    {
      name: "SMS Provider (Twilio)",
      ok: smsReady,
      required: false,
      keys: "SMS_PROVIDER=twilio, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER",
      hint: "Optional. In-app & browser notifications work without external SMS.",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              RoadRescue Configuration & Setup
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Honest integration readiness check for Supabase, Payments, and SMS.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Back Home
          </Link>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-blue-600" />
              Environment Variables Status
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {checks.map((item) => (
              <div
                key={item.name}
                className="flex items-start gap-3 rounded-lg border border-slate-200 p-3.5"
              >
                {item.ok ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle
                    className={`h-5 w-5 shrink-0 mt-0.5 ${
                      item.required ? "text-red-600" : "text-amber-500"
                    }`}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-slate-900">
                      {item.name}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        item.ok
                          ? "bg-emerald-100 text-emerald-800"
                          : item.required
                          ? "bg-red-100 text-red-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {item.ok
                        ? "Configured"
                        : item.required
                        ? "Missing (Required)"
                        : "Optional / Not Set"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-mono text-slate-600 break-all">
                    {item.keys}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{item.hint}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Database className="h-4 w-4 text-blue-600" />
              Database Migration Steps (Supabase SQL Editor or CLI)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-700">
            <p>
              Run{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
                supabase/ALL_MIGRATIONS.sql
              </code>{" "}
              in one paste, or run the numbered files in{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
                supabase/migrations/
              </code>{" "}
              in order:
            </p>
            <ol className="list-decimal pl-5 space-y-1 text-xs font-mono text-slate-800">
              <li>001_schema.sql — 14 tables, indexes, constraints, Storage bucket</li>
              <li>002_rls.sql — Row Level Security & Realtime publication</li>
              <li>003_matching_rpc.sql — Haversine & atomic assignment RPCs</li>
              <li>004_seed_categories.sql — Service categories & base rates</li>
            </ol>
            <div className="rounded-lg bg-slate-900 p-3 text-xs text-slate-100 font-mono flex items-start gap-2">
              <Terminal className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <div>cp .env.example .env.local</div>
                <div># Add Supabase URL + Anon + Service Role keys</div>
                <div>npm run seed:demo</div>
              </div>
            </div>
            <div className="pt-2 flex gap-3">
              <Link
                href="/demo"
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                View Demo Credentials & Guide
              </Link>
              {supabaseReady && (
                <Link
                  href="/login"
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Proceed to Login
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
