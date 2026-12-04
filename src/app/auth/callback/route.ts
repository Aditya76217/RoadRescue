import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  const requestedRole = searchParams.get("role");

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/setup`);
  }

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      const admin = createSupabaseAdminClient();
      const { data: existingProfile } = await admin
        .from("profiles")
        .select("role, full_name, avatar_url")
        .eq("id", data.user.id)
        .maybeSingle();

      // Sync Google OAuth metadata (name / avatar) and optional signup role
      const oauthName =
        (data.user.user_metadata?.full_name as string | undefined) ||
        (data.user.user_metadata?.name as string | undefined) ||
        data.user.email?.split("@")[0] ||
        "RoadRescue User";
      const oauthAvatar =
        (data.user.user_metadata?.avatar_url as string | undefined) ||
        (data.user.user_metadata?.picture as string | undefined) ||
        null;

      let effectiveRole = existingProfile?.role ?? "driver";

      // Only allow upgrading from default 'driver' to 'provider' if explicitly chosen on /register
      if (
        requestedRole === "provider" &&
        (!existingProfile || existingProfile.role === "driver")
      ) {
        effectiveRole = "provider";
      }

      await admin
        .from("profiles")
        .update({
          role: effectiveRole,
          ...(existingProfile?.full_name ? {} : { full_name: oauthName }),
          ...(oauthAvatar ? { avatar_url: oauthAvatar } : {}),
        })
        .eq("id", data.user.id);

      if (next) {
        return NextResponse.redirect(`${origin}${next}`);
      }

      const dest =
        effectiveRole === "admin"
          ? "/admin"
          : effectiveRole === "provider"
          ? "/provider"
          : "/driver";
      return NextResponse.redirect(`${origin}${dest}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
