import { AppNavbar } from "@/components/AppNavbar";
import { DemoModeClient } from "@/components/demo/DemoModeClient";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function DemoPage() {
  const session = await getCurrentUserProfile();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <AppNavbar profile={session?.profile ?? null} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <DemoModeClient supabaseReady={isSupabaseConfigured()} />
      </main>
    </div>
  );
}
