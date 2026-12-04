# RoadRescue – Smart Roadside Assistance Platform

**Live Deployment:** https://road-rescue-ruby.vercel.app

A full-stack, role-based on-road vehicle breakdown assistance platform connecting stranded motorists with nearby admin-verified service providers in real time.

## Key Capabilities
- **Driver Portal (`/driver`)**: Registration & login, driver profile, vehicle registration & default selection, trusted SOS contacts, breakdown request creation with GPS auto-detect / manual OpenStreetMap pin & photo upload (`breakdown-images` bucket), 8-stage live tracking, OSRM road route & ETA vs Haversine straight-line distance, Cash & Razorpay test mode payments, ratings, and complaints.
- **Service Provider Portal (`/provider`)**: Workshop/technician onboarding, service category selection, admin verification enforcement (only `verified` providers can go Online), availability toggle, live GPS updates, real-time incoming request accept/reject with automatic failover, active job status updates, OSRM navigation, earnings summary, and customer reviews.
- **Admin Operations Console (`/admin`)**: KPI analytics, response-time metrics, category distribution chart, provider verification/rejection/suspension, live request monitoring with map locator, active SOS alert monitor, complaint queue resolution, service category & pricing CRUD, user suspension, payment ledger, and CSV report export.
- **SOS & Highway Safety (`/sos`)**: Captures emergency GPS coordinates, records `emergency_alerts`, notifies saved trusted contacts via SMS adapter (when configured) & quick-action SMS/call links, displays roadside safety tips, and provides direct `112` (India Emergency) and `1033` (NHAI Highway Helpline) call actions.
- **Demo Mode (`/demo`)**: Clearly badged non-production testing mode with seeded demo credentials and an interactive Haversine + simulated GPS preview (`SIMULATED DEMO GPS`).

## Technology Stack
- **Frontend**: Next.js (App Router), React, TypeScript, Tailwind CSS, Lucide React
- **Backend & Auth**: Next.js Route Handlers, Supabase SSR & Service Role clients, `src/proxy.ts` route protection
- **Database & Realtime**: Supabase PostgreSQL (14 normalized tables, RLS, PL/pgSQL atomic matching RPCs, Storage, Realtime)
- **Maps & Routing**: Leaflet + OpenStreetMap, Browser Geolocation API, Haversine ($R = 6371\text{ km}$), OSRM routing API

## Local Setup Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   ```bash
   cp .env.example .env.local
   ```
   Fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. Optional keys: Razorpay test mode keys and Twilio SMS keys.

3. **Run PostgreSQL migrations in Supabase** (in SQL Editor or Supabase CLI, in order):
   - `supabase/migrations/001_schema.sql`
   - `supabase/migrations/002_rls.sql`
   - `supabase/migrations/003_matching_rpc.sql`
   - `supabase/migrations/004_seed_categories.sql`

4. **Seed Demo Accounts & Sample Data**:
   ```bash
   npm run seed:demo
   ```

5. **Run Development Server**:
   ```bash
   npm run dev
   ```
   Visit `http://localhost:3000` (or `/setup` to verify environment status).

## Demo Mode Credentials (Non-Production Only)

| Role | Email | Password |
|---|---|---|
| Driver | `driver.demo@roadrescue.local` | `DemoDriver!123` |
| Verified Provider #1 | `provider1.demo@roadrescue.local` | `DemoProvider!123` |
| Verified Provider #2 | `provider2.demo@roadrescue.local` | `DemoProvider!123` |
| Pending Provider | `pending.provider@roadrescue.local` | `DemoProvider!123` |
| Admin | `admin.demo@roadrescue.local` | `DemoAdmin!123` |

> [!NOTE]
> Never use demo credentials in production. Disable demo helpers by setting `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` in production environments.

## Verification Commands
```bash
npm test         # Vitest unit tests (Haversine, matching/failover, lifecycle rules)
npm run typecheck
npm run lint
npm run build
```

## Documentation
- [System Architecture](docs/ARCHITECTURE.md)
- [Development Roadmap](docs/ROADMAP.md)
- [Testing & Validation Guide](docs/TESTING.md)
- [Deployment Guide (Vercel + Supabase)](docs/DEPLOYMENT.md)
