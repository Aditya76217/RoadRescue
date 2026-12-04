import { isDemoModeEnabled, isSupabaseConfigured } from "@/lib/env";
import { LoginClient } from "@/components/auth/LoginClient";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <LoginClient
      supabaseReady={isSupabaseConfigured()}
      demoEnabled={isDemoModeEnabled()}
    />
  );
}
