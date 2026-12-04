import { createBrowserClient } from "@supabase/ssr";

export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anon || url.includes("your-project-ref")) {
    throw new Error(
      "Supabase environment variables are not configured. Visit /setup to configure .env.local."
    );
  }

  return createBrowserClient(url, anon);
}
