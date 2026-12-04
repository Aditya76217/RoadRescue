import Link from "next/link";
import { Radio, ShieldAlert, LogOut, LayoutDashboard } from "lucide-react";
import { NotificationBell } from "@/components/NotificationBell";
import { isSupabaseConfigured } from "@/lib/env";
import type { Profile } from "@/types/database";

interface AppNavbarProps {
  profile: Profile | null;
  rightSlot?: React.ReactNode;
}

export function AppNavbar({ profile, rightSlot }: AppNavbarProps) {
  const supabaseReady = isSupabaseConfigured();
  const roleLabel =
    profile?.role === "admin"
      ? "Admin Console"
      : profile?.role === "provider"
      ? "Provider Portal"
      : "Driver App";

  const homePath =
    profile?.role === "admin"
      ? "/admin"
      : profile?.role === "provider"
      ? "/provider"
      : "/driver";

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800 bg-[#0a1628] text-white shadow-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Radio className="h-4 w-4" />
            </div>
            <span className="font-bold tracking-tight text-base sm:text-lg">
              RoadRescue
            </span>
          </Link>
          {profile && (
            <Link
              href={homePath}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-blue-500/20 border border-blue-400/30 px-2.5 py-0.5 text-xs font-semibold text-blue-200 hover:bg-blue-500/30"
            >
              <LayoutDashboard className="h-3 w-3" />
              {roleLabel}
            </Link>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {!supabaseReady && (
            <Link
              href="/demo"
              className="hidden md:inline-flex items-center rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/30"
            >
              DEMO SANDBOX
            </Link>
          )}
          {rightSlot}
          {profile && <NotificationBell userId={profile.id} />}
          <Link
            href="/sos"
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 transition-colors"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>SOS</span>
          </Link>

          {profile ? (
            <div className="flex items-center gap-2 border-l border-slate-700 pl-3">
              <div className="hidden md:block text-right">
                <p className="text-xs font-semibold text-white leading-none">
                  {profile.full_name}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {profile.email}
                </p>
              </div>
              <form action="/api/auth/logout" method="post">
                <button
                  type="submit"
                  title="Sign out"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </form>
            </div>
          ) : (
            <Link
              href="/login"
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
