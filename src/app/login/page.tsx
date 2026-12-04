import { isDemoModeEnabled, isSupabaseConfigured } from "@/lib/env";
import { LoginClient } from "@/components/auth/LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage(props: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await props.searchParams;
  return (
    <LoginClient
      supabaseReady={isSupabaseConfigured()}
      demoEnabled={isDemoModeEnabled()}
      initialError={error ?? null}
    />
  );
}
