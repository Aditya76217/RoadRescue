import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getDemoSessionProfile } from "@/lib/demo-auth";
import { isDemoModeEnabled, isSupabaseConfigured } from "@/lib/env";
import type { Profile, UserRole } from "@/types/database";

export async function getCurrentUserProfile(): Promise<{
  userId: string;
  profile: Profile;
  mode: "supabase" | "demo";
} | null> {
  if (!isSupabaseConfigured()) {
    if (!isDemoModeEnabled()) return null;
    const demo = await getDemoSessionProfile();
    return demo ? { ...demo, mode: "demo" } : null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile) return null;

  return { userId: user.id, profile: profile as Profile, mode: "supabase" };
}

export async function requireRole(allowedRoles: UserRole[]): Promise<{
  userId: string;
  profile: Profile;
  mode: "supabase" | "demo";
}> {
  if (!isSupabaseConfigured() && !isDemoModeEnabled()) {
    redirect("/setup");
  }

  const session = await getCurrentUserProfile();
  if (!session) {
    redirect("/login");
  }

  if (!session.profile.is_active) {
    redirect("/login?error=account_suspended");
  }

  if (!allowedRoles.includes(session.profile.role)) {
    const target =
      session.profile.role === "admin"
        ? "/admin"
        : session.profile.role === "provider"
        ? "/provider"
        : "/driver";
    redirect(target);
  }

  return session;
}
