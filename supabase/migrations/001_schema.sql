-- ============================================================================
-- RoadRescue – Migration 001: Core PostgreSQL Schema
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
