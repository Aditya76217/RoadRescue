-- ============================================================================
-- RoadRescue â€“ Migration 001: Core PostgreSQL Schema
-- ============================================================================

create extension if not exists "pgcrypto";

-- Helper trigger function to maintain updated_at timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. Service Categories (Admin-managed service catalog & pricing)
-- ----------------------------------------------------------------------------
create table if not exists public.service_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  base_price numeric(10, 2) not null check (base_price >= 0),
  per_km_rate numeric(10, 2) not null check (per_km_rate >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_service_categories_updated_at
  before update on public.service_categories
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Profiles (Linked 1:1 with auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  phone text,
  role text not null default 'driver' check (role in ('driver', 'provider', 'admin')),
  avatar_url text,
  city text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Vehicles (Owned by drivers)
-- ----------------------------------------------------------------------------
create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.profiles(id) on delete cascade,
  registration_number text not null,
  vehicle_type text not null,
  brand text not null,
  model text not null,
  fuel_type text not null,
  year integer check (year is null or (year >= 1950 and year <= 2100)),
  color text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_driver_vehicle_reg unique (driver_id, registration_number)
);

create index if not exists idx_vehicles_driver_id on public.vehicles(driver_id);

create trigger trg_vehicles_updated_at
  before update on public.vehicles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Service Providers (Admin-verified roadside assistance providers)
-- ----------------------------------------------------------------------------
create table if not exists public.service_providers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  business_name text not null,
  contact_phone text not null,
  operating_area text not null,
  service_radius_km numeric(6, 2) not null default 25.00 check (service_radius_km > 0 and service_radius_km <= 200),
  license_number text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'verified', 'rejected', 'suspended')),
  verification_notes text,
  verified_at timestamptz,
  verified_by uuid references public.profiles(id) on delete set null,
  is_available boolean not null default false,
  rating_avg numeric(3, 2) not null default 5.00 check (rating_avg >= 0 and rating_avg <= 5),
  total_reviews integer not null default 0 check (total_reviews >= 0),
  completed_jobs integer not null default 0 check (completed_jobs >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_service_providers_status_avail
  on public.service_providers(verification_status, is_available);

create trigger trg_service_providers_updated_at
  before update on public.service_providers
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Provider Services (Capabilities offered by each provider)
-- ----------------------------------------------------------------------------
create table if not exists public.provider_services (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.service_providers(id) on delete cascade,
  category_slug text not null references public.service_categories(slug) on update cascade on delete cascade,
  base_fee numeric(10, 2) not null default 0 check (base_fee >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint uq_provider_category unique (provider_id, category_slug)
);

create index if not exists idx_provider_services_category on public.provider_services(category_slug, is_active);

-- ----------------------------------------------------------------------------
-- 6. Provider Locations (Latest GPS coordinates; gated by RLS)
-- ----------------------------------------------------------------------------
create table if not exists public.provider_locations (
  provider_id uuid primary key references public.service_providers(id) on delete cascade,
  latitude double precision not null check (latitude >= -90 and latitude <= 90),
  longitude double precision not null check (longitude >= -180 and longitude <= 180),
  heading double precision,
  speed_kmh double precision,
  is_simulated boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 7. Service Requests (Core breakdown assistance lifecycle)
-- ----------------------------------------------------------------------------
create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.profiles(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  assigned_provider_id uuid references public.service_providers(id) on delete set null,
  category_slug text not null references public.service_categories(slug) on update cascade,
  problem_description text not null,
  additional_instructions text,
  image_urls text[] not null default '{}',
  breakdown_lat double precision not null check (breakdown_lat >= -90 and breakdown_lat <= 90),
  breakdown_lng double precision not null check (breakdown_lng >= -180 and breakdown_lng <= 180),
  breakdown_address text,
  status text not null default 'created' check (
    status in (
      'created',
      'searching',
      'provider_assigned',
      'provider_accepted',
      'provider_on_the_way',
      'provider_arrived',
      'in_progress',
      'completed',
      'cancelled'
    )
  ),
  straight_line_distance_km numeric(8, 3),
  road_distance_km numeric(8, 3),
  estimated_eta_minutes integer,
  estimated_cost numeric(10, 2),
  final_cost numeric(10, 2),
  cancellation_reason text,
  matched_at timestamptz,
  accepted_at timestamptz,
  arrived_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_service_requests_driver on public.service_requests(driver_id, created_at desc);
create index if not exists idx_service_requests_provider on public.service_requests(assigned_provider_id, status);
create index if not exists idx_service_requests_status on public.service_requests(status, created_at desc);

create trigger trg_service_requests_updated_at
  before update on public.service_requests
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. Request Assignments (Offer & failover history; prevents duplicate offers)
-- ----------------------------------------------------------------------------
create table if not exists public.request_assignments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  provider_id uuid not null references public.service_providers(id) on delete cascade,
  status text not null default 'offered'
    check (status in ('offered', 'accepted', 'rejected', 'timed_out', 'cancelled')),
  haversine_distance_km numeric(8, 3) not null,
  match_score numeric(10, 4) not null,
  attempt_number integer not null default 1,
  expires_at timestamptz not null,
  responded_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_request_provider_attempt unique (request_id, provider_id)
);

-- Ensure at most one currently 'offered' or 'accepted' assignment per request
create unique index if not exists uq_active_assignment_per_request
  on public.request_assignments(request_id)
  where status in ('offered', 'accepted');

create index if not exists idx_request_assignments_provider
  on public.request_assignments(provider_id, status);

create trigger trg_request_assignments_updated_at
  before update on public.request_assignments
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. Trusted Contacts (SOS emergency contacts per driver)
-- ----------------------------------------------------------------------------
create table if not exists public.trusted_contacts (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  phone text not null,
  relationship text,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_trusted_contacts_driver on public.trusted_contacts(driver_id);

create trigger trg_trusted_contacts_updated_at
  before update on public.trusted_contacts
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. Emergency Alerts (SOS incidents)
-- ----------------------------------------------------------------------------
create table if not exists public.emergency_alerts (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.profiles(id) on delete cascade,
  request_id uuid references public.service_requests(id) on delete set null,
  latitude double precision not null check (latitude >= -90 and latitude <= 90),
  longitude double precision not null check (longitude >= -180 and longitude <= 180),
  address_hint text,
  notes text,
  notified_contact_ids uuid[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'resolved')),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_emergency_alerts_driver on public.emergency_alerts(driver_id, created_at desc);
create index if not exists idx_emergency_alerts_status on public.emergency_alerts(status, created_at desc);

create trigger trg_emergency_alerts_updated_at
  before update on public.emergency_alerts
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 11. Payments (Razorpay test mode + Cash)
-- ----------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.service_requests(id) on delete cascade,
  driver_id uuid not null references public.profiles(id) on delete cascade,
  provider_id uuid references public.service_providers(id) on delete set null,
  amount numeric(10, 2) not null check (amount >= 0),
  currency text not null default 'INR',
  method text not null check (method in ('razorpay', 'cash')),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'refunded')),
  razorpay_order_id text,
  razorpay_payment_id text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payments_driver on public.payments(driver_id);
create index if not exists idx_payments_provider on public.payments(provider_id);

create trigger trg_payments_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 12. Reviews (1 review per completed request)
-- ----------------------------------------------------------------------------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.service_requests(id) on delete cascade,
  driver_id uuid not null references public.profiles(id) on delete cascade,
  provider_id uuid not null references public.service_providers(id) on delete cascade,
  rating integer not null check (rating >= 1 and rating <= 5),
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reviews_provider on public.reviews(provider_id, created_at desc);

create trigger trg_reviews_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 13. Notifications (In-app + Supabase Realtime delivery)
-- ----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'info' check (type in ('info', 'success', 'warning', 'emergency')),
  related_request_id uuid references public.service_requests(id) on delete set null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user on public.notifications(user_id, is_read, created_at desc);

-- ----------------------------------------------------------------------------
-- 14. Complaints (Admin resolution queue)
-- ----------------------------------------------------------------------------
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.service_requests(id) on delete set null,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  against_provider_id uuid references public.service_providers(id) on delete set null,
  subject text not null,
  description text not null,
  status text not null default 'open' check (status in ('open', 'investigating', 'resolved', 'dismissed')),
  admin_notes text,
  resolved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_complaints_status on public.complaints(status, created_at desc);

create trigger trg_complaints_updated_at
  before update on public.complaints
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Auto-create profile when a new Supabase Auth user signs up
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  v_role := coalesce(new.raw_user_meta_data ->> 'role', 'driver');
  if v_role not in ('driver', 'provider', 'admin') then
    v_role := 'driver';
  end if;

  insert into public.profiles (id, email, full_name, phone, role, city)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, 'user'), '@', 1)),
    new.raw_user_meta_data ->> 'phone',
    v_role,
    new.raw_user_meta_data ->> 'city'
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(nullif(excluded.full_name, ''), public.profiles.full_name);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- Supabase Storage bucket for breakdown vehicle images
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('breakdown-images', 'breakdown-images', true)
on conflict (id) do nothing;
-- ============================================================================
-- RoadRescue â€“ Migration 002: Row Level Security (RLS) & Realtime Publication
-- ============================================================================

-- Helper functions for RLS (SECURITY DEFINER to avoid recursive policy lookups)
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.current_provider_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.service_providers where user_id = auth.uid();
$$;

create or replace function public.is_request_driver(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.service_requests
    where id = p_request_id and driver_id = auth.uid()
  );
$$;

create or replace function public.is_provider_offered_request(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.request_assignments
    where request_id = p_request_id
      and provider_id = public.current_provider_id()
      and status in ('offered', 'accepted')
  );
$$;

create or replace function public.is_provider_assigned_to_vehicle(p_vehicle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.service_requests sr
    where sr.vehicle_id = p_vehicle_id
      and (
        sr.assigned_provider_id = public.current_provider_id()
        or exists (
          select 1 from public.request_assignments ra
          where ra.request_id = sr.id
            and ra.provider_id = public.current_provider_id()
            and ra.status in ('offered', 'accepted')
        )
      )
  );
$$;

-- Enable RLS on all tables
alter table public.service_categories enable row level security;
alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.service_providers enable row level security;
alter table public.provider_services enable row level security;
alter table public.provider_locations enable row level security;
alter table public.service_requests enable row level security;
alter table public.request_assignments enable row level security;
alter table public.trusted_contacts enable row level security;
alter table public.emergency_alerts enable row level security;
alter table public.payments enable row level security;
alter table public.reviews enable row level security;
alter table public.notifications enable row level security;
alter table public.complaints enable row level security;

-- ----------------------------------------------------------------------------
-- service_categories: Public read of active categories, admin full access
-- ----------------------------------------------------------------------------
create policy "Anyone can view active categories"
  on public.service_categories for select
  using (is_active = true or public.is_admin());

create policy "Admins manage categories"
  on public.service_categories for all
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- profiles: Users manage own profile; providers/drivers see limited counterpart
-- during active assigned requests; admins see all.
-- ----------------------------------------------------------------------------
create policy "Users view own profile"
  on public.profiles for select
  using (
    id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.service_requests sr
      where (
        sr.driver_id = profiles.id
        and sr.assigned_provider_id = public.current_provider_id()
        and sr.status in ('provider_accepted', 'provider_on_the_way', 'provider_arrived', 'in_progress', 'completed')
      )
      or (
        sr.driver_id = auth.uid()
        and sr.assigned_provider_id is not null
        and exists (
          select 1 from public.service_providers sp
          where sp.id = sr.assigned_provider_id and sp.user_id = profiles.id
        )
      )
    )
  );

create policy "Users update own profile"
  on public.profiles for update
  using (id = auth.uid() or public.is_admin())
  with check (
    (id = auth.uid() and role = (select p.role from public.profiles p where p.id = auth.uid()))
    or public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- vehicles: Drivers own CRUD; assigned provider can read vehicle for active job
-- ----------------------------------------------------------------------------
create policy "Drivers manage own vehicles"
  on public.vehicles for all
  using (driver_id = auth.uid() or public.is_admin())
  with check (driver_id = auth.uid() or public.is_admin());

create policy "Assigned providers read job vehicle"
  on public.vehicles for select
  using (public.is_provider_assigned_to_vehicle(vehicles.id));

-- ----------------------------------------------------------------------------
-- service_providers: Verified providers visible to authenticated users; own edit; admin all
-- ----------------------------------------------------------------------------
create policy "Read verified or own provider profile"
  on public.service_providers for select
  using (
    verification_status = 'verified'
    or user_id = auth.uid()
    or public.is_admin()
  );

create policy "Provider creates own record"
  on public.service_providers for insert
  with check (user_id = auth.uid() or public.is_admin());

create policy "Provider updates own non-verification fields"
  on public.service_providers for update
  using (user_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (
      user_id = auth.uid()
      and verification_status = (
        select sp.verification_status from public.service_providers sp where sp.id = service_providers.id
      )
    )
  );

-- ----------------------------------------------------------------------------
-- provider_services
-- ----------------------------------------------------------------------------
create policy "Read provider services"
  on public.provider_services for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.service_providers sp
      where sp.id = provider_services.provider_id
        and (sp.verification_status = 'verified' or sp.user_id = auth.uid())
    )
  );

create policy "Provider manages own services"
  on public.provider_services for all
  using (provider_id = public.current_provider_id() or public.is_admin())
  with check (provider_id = public.current_provider_id() or public.is_admin());

-- ----------------------------------------------------------------------------
-- provider_locations: Strict privacy! Only provider self, admin, or driver with
-- an ACTIVE accepted/en-route/in-progress request assigned to that provider.
-- ----------------------------------------------------------------------------
create policy "Strict provider location visibility"
  on public.provider_locations for select
  using (
    provider_id = public.current_provider_id()
    or public.is_admin()
    or exists (
      select 1 from public.service_requests sr
      where sr.driver_id = auth.uid()
        and sr.assigned_provider_id = provider_locations.provider_id
        and sr.status in ('provider_accepted', 'provider_on_the_way', 'provider_arrived', 'in_progress')
    )
  );

create policy "Provider upserts own location"
  on public.provider_locations for all
  using (provider_id = public.current_provider_id() or public.is_admin())
  with check (provider_id = public.current_provider_id() or public.is_admin());

-- ----------------------------------------------------------------------------
-- service_requests: Driver owns; assigned or offered provider can read; assigned provider updates status
-- ----------------------------------------------------------------------------
create policy "Driver and assigned provider read service requests"
  on public.service_requests for select
  using (
    driver_id = auth.uid()
    or assigned_provider_id = public.current_provider_id()
    or public.is_admin()
    or public.is_provider_offered_request(service_requests.id)
  );

create policy "Drivers create own requests"
  on public.service_requests for insert
  with check (driver_id = auth.uid() or public.is_admin());

create policy "Driver or assigned provider updates request"
  on public.service_requests for update
  using (
    driver_id = auth.uid()
    or assigned_provider_id = public.current_provider_id()
    or public.is_admin()
  )
  with check (
    driver_id = auth.uid()
    or assigned_provider_id = public.current_provider_id()
    or public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- request_assignments
-- ----------------------------------------------------------------------------
create policy "Relevant parties read request assignments"
  on public.request_assignments for select
  using (
    public.is_admin()
    or provider_id = public.current_provider_id()
    or public.is_request_driver(request_assignments.request_id)
  );

create policy "Admin manages assignments"
  on public.request_assignments for all
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- trusted_contacts
-- ----------------------------------------------------------------------------
create policy "Drivers manage own trusted contacts"
  on public.trusted_contacts for all
  using (driver_id = auth.uid() or public.is_admin())
  with check (driver_id = auth.uid() or public.is_admin());

-- ----------------------------------------------------------------------------
-- emergency_alerts
-- ----------------------------------------------------------------------------
create policy "Driver and admin read emergency alerts"
  on public.emergency_alerts for select
  using (driver_id = auth.uid() or public.is_admin());

create policy "Driver creates and resolves own emergency alert"
  on public.emergency_alerts for insert
  with check (driver_id = auth.uid() or public.is_admin());

create policy "Driver or admin updates emergency alert"
  on public.emergency_alerts for update
  using (driver_id = auth.uid() or public.is_admin())
  with check (driver_id = auth.uid() or public.is_admin());

-- ----------------------------------------------------------------------------
-- payments
-- ----------------------------------------------------------------------------
create policy "Driver provider and admin read payments"
  on public.payments for select
  using (
    driver_id = auth.uid()
    or provider_id = public.current_provider_id()
    or public.is_admin()
  );

create policy "Driver creates payment for own request"
  on public.payments for insert
  with check (driver_id = auth.uid() or public.is_admin());

create policy "Admin or payment owner updates payment"
  on public.payments for update
  using (driver_id = auth.uid() or provider_id = public.current_provider_id() or public.is_admin())
  with check (driver_id = auth.uid() or provider_id = public.current_provider_id() or public.is_admin());

-- ----------------------------------------------------------------------------
-- reviews
-- ----------------------------------------------------------------------------
create policy "Authenticated users read reviews"
  on public.reviews for select
  using (auth.role() = 'authenticated' or public.is_admin());

create policy "Drivers create reviews for own completed requests"
  on public.reviews for insert
  with check (
    driver_id = auth.uid()
    and exists (
      select 1 from public.service_requests sr
      where sr.id = reviews.request_id
        and sr.driver_id = auth.uid()
        and sr.status = 'completed'
    )
  );

-- ----------------------------------------------------------------------------
-- notifications
-- ----------------------------------------------------------------------------
create policy "Users read and mark own notifications"
  on public.notifications for select
  using (user_id = auth.uid() or public.is_admin());

create policy "Users update own notifications"
  on public.notifications for update
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

create policy "Admins insert notifications"
  on public.notifications for insert
  with check (public.is_admin() or user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- complaints
-- ----------------------------------------------------------------------------
create policy "Reporter and admin read complaints"
  on public.complaints for select
  using (reporter_id = auth.uid() or public.is_admin());

create policy "Authenticated users file complaints"
  on public.complaints for insert
  with check (reporter_id = auth.uid());

create policy "Admins update complaints"
  on public.complaints for update
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- Storage policies for breakdown-images bucket
-- ----------------------------------------------------------------------------
create policy "Authenticated users upload breakdown images"
  on storage.objects for insert
  with check (
    bucket_id = 'breakdown-images'
    and auth.role() = 'authenticated'
  );

create policy "Public read breakdown images"
  on storage.objects for select
  using (bucket_id = 'breakdown-images');

-- ----------------------------------------------------------------------------
-- Supabase Realtime Publication
-- ----------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array[
      'service_requests',
      'request_assignments',
      'provider_locations',
      'emergency_alerts',
      'notifications',
      'service_providers',
      'payments',
      'reviews',
      'complaints'
    ]
    loop
      begin
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      exception
        when duplicate_object then null;
      end;
    end loop;
  end if;
end;
$$;
-- ============================================================================
-- RoadRescue â€“ Migration 003: Haversine Formula & Atomic Matching RPCs
-- ============================================================================

-- Exact Haversine geographical distance in km (R = 6371 km)
create or replace function public.calculate_haversine_km(
  lat1 double precision,
  lng1 double precision,
  lat2 double precision,
  lng2 double precision
)
returns double precision
language plpgsql
immutable
as $$
declare
  r constant double precision := 6371.0;
  dlat double precision;
  dlng double precision;
  a double precision;
  c double precision;
begin
  dlat := radians(lat2 - lat1);
  dlng := radians(lng2 - lng1);
  a := power(sin(dlat / 2.0), 2)
       + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(dlng / 2.0), 2);
  c := 2.0 * atan2(sqrt(a), sqrt(greatest(0.0, 1.0 - a)));
  return r * c;
end;
$$;

-- ----------------------------------------------------------------------------
-- Atomic Nearest-Provider Assignment RPC
-- Prevents duplicate assignments & race conditions via row-level FOR UPDATE lock.
-- ----------------------------------------------------------------------------
create or replace function public.assign_nearest_provider(
  p_request_id uuid,
  p_offer_ttl_seconds integer default 90
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.service_requests%rowtype;
  v_candidate record;
  v_attempt integer;
  v_assignment_id uuid;
  v_provider_user_id uuid;
  v_expires_at timestamptz;
begin
  -- Lock the service request row exclusively
  select * into v_req
  from public.service_requests
  where id = p_request_id
  for update;

  if not found then
    return jsonb_build_object('matched', false, 'reason', 'request_not_found');
  end if;

  if v_req.status in ('provider_accepted', 'provider_on_the_way', 'provider_arrived', 'in_progress', 'completed', 'cancelled') then
    return jsonb_build_object('matched', false, 'reason', 'request_already_active_or_closed', 'status', v_req.status);
  end if;

  -- Expire any stale offered assignments for this request
  update public.request_assignments
  set status = 'timed_out',
      responded_at = now()
  where request_id = p_request_id
    and status = 'offered'
    and expires_at <= now();

  -- Check if there is still a live non-expired offer
  if exists (
    select 1 from public.request_assignments
    where request_id = p_request_id and status = 'offered'
  ) then
    return jsonb_build_object('matched', false, 'reason', 'offer_already_pending');
  end if;

  select coalesce(max(attempt_number), 0) + 1
  into v_attempt
  from public.request_assignments
  where request_id = p_request_id;

  -- Find best verified, available provider offering this category within their service radius,
  -- excluding providers already tried for this request and providers currently busy on an active job.
  select
    sp.id as provider_id,
    sp.user_id,
    sp.business_name,
    sp.rating_avg,
    sp.service_radius_km,
    public.calculate_haversine_km(
      v_req.breakdown_lat,
      v_req.breakdown_lng,
      pl.latitude,
      pl.longitude
    ) as haversine_km,
    -- Composite score: lower is better (distance weighted strongly, high rating gives bonus)
    (
      public.calculate_haversine_km(v_req.breakdown_lat, v_req.breakdown_lng, pl.latitude, pl.longitude)
      + ((5.0 - coalesce(sp.rating_avg, 5.0)) * 1.5)
    ) as score
  into v_candidate
  from public.service_providers sp
  join public.provider_services ps
    on ps.provider_id = sp.id
   and ps.category_slug = v_req.category_slug
   and ps.is_active = true
  join public.provider_locations pl
    on pl.provider_id = sp.id
  where sp.verification_status = 'verified'
    and sp.is_available = true
    and not exists (
      select 1 from public.request_assignments ra
      where ra.request_id = p_request_id
        and ra.provider_id = sp.id
    )
    and not exists (
      select 1 from public.service_requests busy
      where busy.assigned_provider_id = sp.id
        and busy.status in ('provider_accepted', 'provider_on_the_way', 'provider_arrived', 'in_progress')
    )
    and public.calculate_haversine_km(v_req.breakdown_lat, v_req.breakdown_lng, pl.latitude, pl.longitude) <= sp.service_radius_km
  order by score asc, sp.rating_avg desc, sp.completed_jobs desc
  limit 1;

  if not found then
    update public.service_requests
    set status = 'searching',
        assigned_provider_id = null
    where id = p_request_id;

    insert into public.notifications (user_id, title, message, type, related_request_id)
    values (
      v_req.driver_id,
      'Searching for nearby providers',
      'No verified available provider matched immediately within radius. Your request stays active in queue.',
      'warning',
      p_request_id
    );

    return jsonb_build_object('matched', false, 'reason', 'no_eligible_provider_found');
  end if;

  v_expires_at := now() + make_interval(secs => greatest(30, p_offer_ttl_seconds));

  insert into public.request_assignments (
    request_id,
    provider_id,
    status,
    haversine_distance_km,
    match_score,
    attempt_number,
    expires_at
  )
  values (
    p_request_id,
    v_candidate.provider_id,
    'offered',
    round(v_candidate.haversine_km::numeric, 3),
    round(v_candidate.score::numeric, 4),
    v_attempt,
    v_expires_at
  )
  returning id into v_assignment_id;

  update public.service_requests
  set status = 'provider_assigned',
      assigned_provider_id = v_candidate.provider_id,
      straight_line_distance_km = round(v_candidate.haversine_km::numeric, 3),
      matched_at = coalesce(matched_at, now())
  where id = p_request_id;

  v_provider_user_id := v_candidate.user_id;

  insert into public.notifications (user_id, title, message, type, related_request_id)
  values (
    v_provider_user_id,
    'New Roadside Assistance Request',
    format('Breakdown %s km away (straight-line). Review and accept before timeout.', round(v_candidate.haversine_km::numeric, 2)),
    'info',
    p_request_id
  );

  insert into public.notifications (user_id, title, message, type, related_request_id)
  values (
    v_req.driver_id,
    'Provider Matched',
    format('%s (%s km away) has been assigned and notified.', v_candidate.business_name, round(v_candidate.haversine_km::numeric, 2)),
    'info',
    p_request_id
  );

  return jsonb_build_object(
    'matched', true,
    'assignment_id', v_assignment_id,
    'provider_id', v_candidate.provider_id,
    'business_name', v_candidate.business_name,
    'haversine_distance_km', round(v_candidate.haversine_km::numeric, 3),
    'attempt_number', v_attempt,
    'expires_at', v_expires_at
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- Atomic Provider Accept / Reject RPC (with automatic next-provider failover)
-- ----------------------------------------------------------------------------
create or replace function public.respond_to_assignment(
  p_assignment_id uuid,
  p_provider_user_id uuid,
  p_accept boolean,
  p_rejection_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_assignment public.request_assignments%rowtype;
  v_provider public.service_providers%rowtype;
  v_req public.service_requests%rowtype;
  v_reassigned jsonb;
begin
  select * into v_provider
  from public.service_providers
  where user_id = p_provider_user_id;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'provider_profile_not_found');
  end if;

  if v_provider.verification_status <> 'verified' then
    return jsonb_build_object('ok', false, 'error', 'provider_not_verified');
  end if;

  select * into v_assignment
  from public.request_assignments
  where id = p_assignment_id
    and provider_id = v_provider.id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'assignment_not_found');
  end if;

  if v_assignment.status <> 'offered' then
    return jsonb_build_object('ok', false, 'error', 'assignment_no_longer_offered', 'status', v_assignment.status);
  end if;

  select * into v_req
  from public.service_requests
  where id = v_assignment.request_id
  for update;

  if p_accept then
    -- Prevent accepting if provider already has an active job
    if exists (
      select 1 from public.service_requests
      where assigned_provider_id = v_provider.id
        and id <> v_req.id
        and status in ('provider_accepted', 'provider_on_the_way', 'provider_arrived', 'in_progress')
    ) then
      return jsonb_build_object('ok', false, 'error', 'provider_already_has_active_job');
    end if;

    update public.request_assignments
    set status = 'accepted',
        responded_at = now()
    where id = v_assignment.id;

    update public.service_requests
    set status = 'provider_accepted',
        assigned_provider_id = v_provider.id,
        accepted_at = now()
    where id = v_req.id;

    insert into public.notifications (user_id, title, message, type, related_request_id)
    values (
      v_req.driver_id,
      'Provider Accepted Your Request',
      format('%s accepted your request and is preparing to depart.', v_provider.business_name),
      'success',
      v_req.id
    );

    return jsonb_build_object('ok', true, 'action', 'accepted', 'request_id', v_req.id);
  else
    update public.request_assignments
    set status = 'rejected',
        responded_at = now(),
        rejection_reason = coalesce(p_rejection_reason, 'Declined by provider')
    where id = v_assignment.id;

    update public.service_requests
    set status = 'searching',
        assigned_provider_id = null
    where id = v_req.id;

    insert into public.notifications (user_id, title, message, type, related_request_id)
    values (
      v_req.driver_id,
      'Reassigning Provider',
      format('%s could not take the job. Trying the next closest verified provider...', v_provider.business_name),
      'warning',
      v_req.id
    );

    v_reassigned := public.assign_nearest_provider(v_req.id, 90);

    return jsonb_build_object(
      'ok', true,
      'action', 'rejected',
      'request_id', v_req.id,
      'reassignment', v_reassigned
    );
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- Keep provider rating_avg & total_reviews updated automatically
-- ----------------------------------------------------------------------------
create or replace function public.sync_provider_rating_stats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.service_providers sp
  set rating_avg = coalesce((
        select round(avg(r.rating)::numeric, 2)
        from public.reviews r
        where r.provider_id = new.provider_id
      ), 5.00),
      total_reviews = (
        select count(*)::integer
        from public.reviews r
        where r.provider_id = new.provider_id
      )
  where sp.id = new.provider_id;
  return new;
end;
$$;

drop trigger if exists trg_reviews_sync_provider on public.reviews;
create trigger trg_reviews_sync_provider
  after insert or update on public.reviews
  for each row execute function public.sync_provider_rating_stats();
-- ============================================================================
-- RoadRescue â€“ Migration 004: Default Service Categories Seed
-- (Idempotent catalog seed safe for both local & production)
-- ============================================================================

insert into public.service_categories (slug, name, description, base_price, per_km_rate, is_active)
values
  ('mechanic', 'Mechanic Assistance', 'Engine diagnostics, overheating, belt/starter faults, and roadside repairs.', 499.00, 25.00, true),
  ('towing', 'Vehicle Towing', 'Flatbed or wheel-lift towing to nearest workshop or preferred garage.', 1299.00, 45.00, true),
  ('tyre_repair', 'Flat Tyre Repair', 'Puncture repair, spare wheel replacement, and tubeless valve service.', 349.00, 20.00, true),
  ('battery', 'Battery Jump-Start', '12V jump-start, terminal cleaning, and alternator check.', 399.00, 20.00, true),
  ('fuel_delivery', 'Emergency Fuel Delivery', 'Emergency petrol/diesel delivery (fuel cost billed at actuals + delivery).', 299.00, 22.00, true),
  ('minor_repair', 'Minor Roadside Repair', 'Key lockout assistance, fuse replacement, wiper/headlight quick fix.', 399.00, 20.00, true)
on conflict (slug) do update
  set name = excluded.name,
      description = excluded.description,
      base_price = excluded.base_price,
      per_km_rate = excluded.per_km_rate;
