# RoadRescue – Phased Development Roadmap

Each phase concludes with verification, automated/manual checks, bug fixes, and documentation updates.

| Phase | Scope | Key Deliverables |
|---|---|---|
| **Phase 1** | Project setup & architecture | Next.js App Router + TS + Tailwind v4 + Lucide + Leaflet dependencies, folder structure, design tokens (Navy/Electric Blue), `ARCHITECTURE.md`, `ROADMAP.md`, `.env.example` |
| **Phase 2** | Database schema & authentication | Complete PostgreSQL migrations (`001_schema.sql`, `002_rls.sql`, `003_matching_rpc.sql`, `004_seed_demo.sql`), Supabase Auth SSR helpers, Login/Register with Role selection, middleware route guards |
| **Phase 3** | Driver dashboard & vehicle management | Driver profile CRUD, Vehicle CRUD (reg no, type, brand, model, fuel type), Trusted Contacts CRUD, Driver layout & status overview |
| **Phase 4** | Provider dashboard & verification | Provider onboarding (categories, operating area, license/workshop info), Admin verification gate (`pending`/`verified`/`rejected`/`suspended`), Online/Offline toggle, live GPS heartbeat |
| **Phase 5** | Service request creation | Interactive breakdown form (5 categories + minor repair), GPS auto-detect + manual map pin, image upload to Supabase Storage, cost estimation |
| **Phase 6** | Nearest-provider matching engine | Haversine implementation (`R = 6371 km`), composite distance+rating ranker, atomic assignment RPC, reject/timeout failover, unit tests for Haversine & ranking |
| **Phase 7** | Live location & request tracking | Interactive Leaflet + OSM map, OSRM road route & ETA vs Haversine straight-line distance display, full 8-state tracking timeline, provider status progression, Razorpay test/Cash payment & reviews |
| **Phase 8** | SOS & notification system | SOS emergency modal/page, GPS capture, `emergency_alerts` persistence, trusted contact alerts, `112` & `1033` direct call links, safety guide, Supabase Realtime + Browser notifications |
| **Phase 9** | Admin dashboard & analytics | Admin metrics, provider verification workflow, live request monitor, complaint resolution, user & category management, payment ledger, CSV/report export, response-time analytics |
| **Phase 10** | Testing, bug fixing, docs & deployment | End-to-end validation suite, Demo Mode with clearly labeled simulated GPS movement, `README.md`, `TESTING.md`, `DEPLOYMENT.md`, `npm run build` & `tsc` verification |
