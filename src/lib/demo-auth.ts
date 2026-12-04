import { cookies } from "next/headers";
import { readDemoDb } from "@/lib/demo-store";
import type { Profile } from "@/types/database";

export const DEMO_COOKIE_NAME = "rr_demo_user_id";

export async function getDemoSessionProfile(): Promise<{
  userId: string;
  profile: Profile;
} | null> {
  const cookieStore = await cookies();
  const userId = cookieStore.get(DEMO_COOKIE_NAME)?.value;
  if (!userId) return null;

  const db = readDemoDb();
  const profile = db.profiles.find((p) => p.id === userId);
  if (!profile) return null;

  return { userId: profile.id, profile };
}
