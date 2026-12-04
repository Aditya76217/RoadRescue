import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  const cookieStore = await cookies();
  const requestedRole =
    searchParams.get("role") ?? cookieStore.get("rr_oauth_role")?.value ?? null;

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

      // Only allow setting 'provider' if explicitly chosen on /register
      if (
        requestedRole === "provider" &&
        (!existingProfile || existingProfile.role === "driver")
      ) {
        effectiveRole = "provider";
      }

      await admin.from("profiles").upsert(
        {
          id: data.user.id,
          email: data.user.email ?? "",
          role: effectiveRole,
          full_name: existingProfile?.full_name || oauthName,
          avatar_url: oauthAvatar ?? existingProfile?.avatar_url ?? null,
        },
        { onConflict: "id" }
      );

      const dest = next
        ? next
        : effectiveRole === "admin"
        ? "/admin"
        : effectiveRole === "provider"
        ? "/provider"
        : "/driver";

      const res = NextResponse.redirect(`${origin}${dest}`);
      res.cookies.delete("rr_oauth_role");
      return res;
    }
  }

  const errMsg = searchParams.get("error_description") || "auth_callback_failed";
  const failRes = NextResponse.redirect(
    `${origin}/login?error=${encodeURIComponent(errMsg)}`
  );
  failRes.cookies.delete("rr_oauth_role");
  return failRes;
}
