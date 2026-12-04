"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Radio, AlertCircle, Loader2, ArrowLeft, LogIn } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Props {
  supabaseReady: boolean;
  demoEnabled: boolean;
  initialError?: string | null;
}

const QUICK_DEMO = [
  { label: "Driver", email: "driver.demo@roadrescue.local", pass: "DemoDriver!123" },
  { label: "Provider #1", email: "provider1.demo@roadrescue.local", pass: "DemoProvider!123" },
  { label: "Admin", email: "admin.demo@roadrescue.local", pass: "DemoAdmin!123" },
];

export function LoginClient({ supabaseReady, demoEnabled, initialError = null }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  async function signInWithCreds(targetEmail: string, targetPassword: string) {
    setError(null);
    setLoading(true);
    try {
      if (!supabaseReady) {
        const res = await fetch("/api/auth/demo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: targetEmail.trim(),
            password: targetPassword,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Demo login failed");
        router.push(json.redirectTo || "/driver");
        router.refresh();
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: targetEmail.trim(),
        password: targetPassword,
      });

      if (signInErr) {
        setError(signInErr.message);
        return;
      }

      if (!data.user) {
        setError("Login failed. Please try again.");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role, is_active")
        .eq("id", data.user.id)
        .single();

      if (profile && !profile.is_active) {
        await supabase.auth.signOut();
        setError("Your account has been suspended by an administrator.");
        return;
      }

      const role = profile?.role ?? "driver";
      const dest =
        role === "admin" ? "/admin" : role === "provider" ? "/provider" : "/driver";
      router.push(dest);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    if (!supabaseReady) {
      setError(
        "Google OAuth requires live Supabase credentials in .env.local and Google provider enabled in Supabase Dashboard."
      );
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (oauthErr) setError(oauthErr.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await signInWithCreds(email, password);
  }

  return (
    <div className="min-h-screen bg-[#0a1628] flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to RoadRescue Home
        </Link>

        <Card className="border-slate-800 shadow-2xl">
          <CardHeader className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <Radio className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-xl">Sign in to RoadRescue</CardTitle>
                  <CardDescription>
                    Driver, Service Provider, or Admin portal
                  </CardDescription>
                </div>
              </div>
              {!supabaseReady && demoEnabled && (
                <Badge variant="warning">DEMO MODE</Badge>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {!supabaseReady && demoEnabled && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
                <p>
                  <strong>Local Demo Mode Active:</strong> Supabase keys are not
                  configured in <code className="bg-amber-100 px-1 rounded">.env.local</code>.
                  Sign in with any demo account below or register a test account.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_DEMO.map((d) => (
                    <button
                      key={d.email}
                      type="button"
                      disabled={loading}
                      onClick={() => signInWithCreds(d.email, d.pass)}
                      className="inline-flex items-center gap-1 rounded-md bg-amber-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-800 cursor-pointer"
                    >
                      <LogIn className="h-3 w-3" />
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="driver.demo@roadrescue.local"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Sign In
              </Button>
            </form>

            {supabaseReady && (
              <>
                <div className="relative my-1">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-slate-200" />
                  </div>
                  <div className="relative flex justify-center text-[11px] uppercase">
                    <span className="bg-white px-2 text-slate-400">or</span>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={loading}
                  onClick={handleGoogleLogin}
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  Continue with Google
                </Button>
              </>
            )}

            <div className="border-t border-slate-200 pt-4 flex items-center justify-between text-xs text-slate-600">
              <span>
                New user?{" "}
                <Link
                  href="/register"
                  className="font-semibold text-blue-600 hover:underline"
                >
                  Create account
                </Link>
              </span>
              <Link
                href="/demo"
                className="font-semibold text-slate-800 hover:text-blue-600"
              >
                All Demo Accounts →
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
