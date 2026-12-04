# RoadRescue – System Architecture

## 1. Overview
**RoadRescue – Smart Roadside Assistance Platform** is a full-stack, multi-role web application connecting stranded drivers with nearby admin-verified roadside assistance providers in real time.

### Core User Roles
1. **Driver (`/driver`)**: Registers vehicles, submits breakdown requests with GPS/manual location and optional photos, tracks assigned providers on a live map, triggers SOS emergencies (112 / 1033 + trusted contacts), pays (Razorpay test mode or cash), and submits ratings/complaints.
2. **Service Provider (`/provider`)**: Registers workshop/service profile and capabilities, awaits admin verification, toggles Online/Offline availability, streams live GPS coordinates during active jobs, accepts/rejects incoming requests, navigates to breakdown locations, updates job lifecycle statuses, and tracks earnings/reviews.
3. **Admin (`/admin`)**: Authenticates via admin role, verifies/rejects/suspends providers, monitors all requests and live incidents, manages service categories and users, handles complaints, views payments, and exports analytical reports (including response times).

---

## 2. Technology Stack
- **Frontend**: Next.js (App Router), React, TypeScript, Tailwind CSS, Shadcn/UI-compatible accessible primitives, Lucide React icons.
- **Backend**: Next.js Route Handlers (`/api/*`) & Server Actions, Node.js runtime, Supabase SSR client + Service Role client (for atomic server-side matching and admin operations).
- **Database & Realtime**: Supabase PostgreSQL with Row Level Security (RLS), atomic PL/pgSQL RPC functions (`assign_nearest_provider`, `respond_to_assignment`), Supabase Realtime Postgres Changes + Broadcast channels, Supabase Storage (`breakdown-images` bucket).
- **Maps & Routing**:
  - **Leaflet + OpenStreetMap** tiles for interactive maps.
  - **Browser Geolocation API** for driver/provider GPS detection (with explicit manual pin fallback).
  - **Haversine Formula** ($R = 6371\text{ km}$) for exact geographical great-circle distance in provider ranking.
  - **OSRM Public/Configurable Routing API** for road distance (`km`), turn-by-turn geometry, and road ETA (`minutes`), clearly separated in the UI from straight-line Haversine distance.
- **Payments & Notifications**:
  - **Razorpay Test Mode** integration-ready architecture (`/api/payments/razorpay/*` with signature verification when keys are configured, plus explicit Cash on Completion flow).
  - **In-app notifications** persisted in PostgreSQL + delivered over **Supabase Realtime**, **Browser Notification API**, and an **SMS Provider Adapter** (Twilio/MSG91 interface ready; never claims SMS was sent unless configured).

---

## 3. High-Level Request & Matching Lifecycle

```
Driver creates request (status: created -> searching)
        │
        ▼
[Matching Engine RPC / Server Action]
  1. Fetch providers where:
     - verification_status = 'verified'
     - is_available = true
     - offers requested service_category
     - has recent location in provider_locations
  2. Compute Haversine distance (R = 6371 km)
  3. Score & rank by distance + rating + active load
  4. Atomically insert `request_assignments` (status: 'offered', expires_at = now + 90s)
     and set `service_requests.status = 'provider_assigned'`
        │
        ├──► Provider Accepts (atomic transaction)
        │      -> request_assignments.status = 'accepted'
        │      -> service_requests.status = 'provider_accepted'
        │      -> Realtime notifies Driver; live GPS sharing active
        │      -> Status transitions: provider_on_the_way -> provider_arrived -> in_progress -> completed
        │
        └──► Provider Rejects OR Offer Expires
               -> request_assignments.status = 'rejected' | 'timed_out'
               -> Engine excludes previously tried providers & assigns next best provider
               -> If none left -> service_requests.status = 'searching' (or 'no_provider_found' notify)
```

---

## 4. Security & Privacy Controls
1. **Row Level Security (RLS)** enabled on all 14 tables (`service_categories` + 13 core tables).
2. **Location Privacy**: `provider_locations` and `service_requests` coordinates are strictly gated so:
   - Drivers only read `provider_locations` for the provider currently assigned to their **active** request (`provider_accepted`, `provider_on_the_way`, `provider_arrived`, `in_progress`).
   - Providers only read driver breakdown coordinates for requests offered or assigned to them.
   - Emergency SOS coordinates are accessible to the creating driver and admins.
3. **Atomic Assignment Locking**: Database-level row locking (`SELECT ... FOR UPDATE SKIP LOCKED` / conditional updates inside PL/pgSQL) prevents duplicate provider assignments and race conditions on concurrent acceptances.
4. **Honest Integration States**:
   - Missing Supabase credentials trigger a clear setup/configuration screen and optional Demo Mode warning banner—never silently faking production persistence.
   - Missing Razorpay / SMS API keys clearly report "Test/Unconfigured Mode" instead of pretending live charges or SMS dispatches occurred.
   - SOS clearly presents `tel:112` (India Emergency) and `tel:1033` (NHAI Highway Helpline) without claiming automated police/ambulance dispatch.
