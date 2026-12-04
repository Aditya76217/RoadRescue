-- ============================================================================
-- RoadRescue – Migration 002: Row Level Security (RLS) & Realtime Publication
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
