import { isDemoModeEnabled, isSupabaseConfigured } from "@/lib/env";
import { RegisterClient } from "@/components/auth/RegisterClient";

export const dynamic = "force-dynamic";

export default function RegisterPage() {
  return (
    <RegisterClient
      supabaseReady={isSupabaseConfigured()}
      demoEnabled={isDemoModeEnabled()}
    />
  );
}
