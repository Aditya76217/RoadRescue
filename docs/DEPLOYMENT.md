# RoadRescue – Production Deployment Guide (Supabase Cloud + Vercel)

## 1. Supabase Cloud Setup
1. Create a new project in [Supabase Cloud](https://supabase.com/dashboard).
2. Open **SQL Editor** and execute the migrations in exact order:
   1. `supabase/migrations/001_schema.sql`
   2. `supabase/migrations/002_rls.sql`
   3. `supabase/migrations/003_matching_rpc.sql`
   4. `supabase/migrations/004_seed_categories.sql`
3. Under **Authentication → URL Configuration**, add your production Vercel URL (`https://road-rescue-ruby.vercel.app/auth/callback`) to Redirect URLs and set **Site URL** to `https://road-rescue-ruby.vercel.app`.
4. Under **Database → Replication / Publications**, verify `supabase_realtime` includes `service_requests`, `request_assignments`, `provider_locations`, `emergency_alerts`, and `notifications`.
5. Under **Storage**, verify the `breakdown-images` bucket exists.

## 2. Vercel Deployment
1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the repository into [Vercel](https://vercel.com/new).
3. Configure Environment Variables in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (Server-only; never prefix with `NEXT_PUBLIC_`)
   - `NEXT_PUBLIC_APP_URL` (`https://road-rescue-ruby.vercel.app`)
   - `NEXT_PUBLIC_OSRM_BASE_URL` (`https://router.project-osrm.org` or self-hosted OSRM)
   - `NEXT_PUBLIC_ENABLE_DEMO_MODE` (`false` in production; `true` for staging/demo)
   - Optional: `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `SMS_PROVIDER`, Twilio keys.
4. Deploy and verify `/setup` shows all required Supabase checks as **Configured**.
