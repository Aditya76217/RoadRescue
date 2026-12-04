# RoadRescue – Testing & Validation Guide

## 1. Automated Unit Tests (`Vitest`)
Run:
```bash
npm test
```
Covered suites:
- `tests/matching.test.ts`:
  - Haversine formula accuracy ($R = 6371\text{ km}$) on zero-distance, intra-city (Shivajinagar ↔ Wakad), and inter-city (Mumbai ↔ Pune) coordinates.
  - Provider eligibility filtering (excludes `pending`, `rejected`, `suspended`, `is_available = false`, busy active-job providers, out-of-radius providers, and unsupported service categories).
  - Composite distance + rating ranking and rejection failover exclusion.
- `tests/workflows.test.ts`:
  - 8-state request lifecycle validation (`created` → `completed`).
  - Location-sharing status gating (`provider_accepted` through `in_progress` only).
  - India emergency helplines (`112`, `1033`) and formatting helpers.

## 2. Typechecking, Lint, and Production Build
```bash
npm run typecheck
npm run lint
npm run build
```

## 3. End-to-End Manual Workflow Checklist (with Supabase Connected)

| # | Workflow | Expected Result |
|---|---|---|
| 1 | Driver registration & login | Creates `auth.users` + `profiles` (`role='driver'`), redirects to `/driver`. |
| 2 | Vehicle registration | Vehicle persists in `vehicles`; default star switches cleanly. |
| 3 | Breakdown request creation | `service_requests` created with GPS/manual coords and optional Storage image URLs. |
| 4 | Nearest provider matching | `assign_nearest_provider` RPC matches nearest verified online provider and logs `request_assignments`. |
| 5 | Straight-line vs road distance | UI distinguishes Haversine geo distance from OSRM road distance & ETA. |
| 6 | Provider acceptance | `respond_to_assignment(accept=true)` sets `provider_accepted` atomically and unlocks live tracking. |
| 7 | Provider rejection & failover | `respond_to_assignment(accept=false)` marks `rejected` and assigns next eligible provider. |
| 8 | Live GPS tracking | Provider GPS updates stream via Supabase Realtime to Driver map only during active statuses. |
| 9 | Job status progression | Provider transitions `provider_on_the_way` → `provider_arrived` → `in_progress` → `completed`. |
| 10 | SOS emergency record | `/sos` captures GPS, creates `emergency_alerts`, notifies admins/driver, shows `112`/`1033` links. |
| 11 | Provider verification gate | Pending provider cannot go online until Admin clicks Verify on `/admin`. |
| 12 | Payment workflow | Cash payment marks `payments.status = 'paid'`; Razorpay test mode creates signed orders when keys are set. |
| 13 | Reviews & feedback | Completed request accepts 1–5 star review and updates `service_providers.rating_avg`. |
| 14 | Row Level Security (RLS) | Drivers cannot query other drivers' requests/contacts or unassigned provider locations. |
