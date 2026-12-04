-- ============================================================================
-- RoadRescue – Migration 005: Break RLS Policy Mutual Recursion
-- Run this in Supabase SQL Editor if you already ran 002_rls.sql / ALL_MIGRATIONS.sql
-- ============================================================================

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

drop policy if exists "Assigned providers read job vehicle" on public.vehicles;
create policy "Assigned providers read job vehicle"
  on public.vehicles for select
  using (public.is_provider_assigned_to_vehicle(vehicles.id));

drop policy if exists "Driver and assigned provider read service requests" on public.service_requests;
create policy "Driver and assigned provider read service requests"
  on public.service_requests for select
  using (
    driver_id = auth.uid()
    or assigned_provider_id = public.current_provider_id()
    or public.is_admin()
    or public.is_provider_offered_request(service_requests.id)
  );

drop policy if exists "Relevant parties read request assignments" on public.request_assignments;
create policy "Relevant parties read request assignments"
  on public.request_assignments for select
  using (
    public.is_admin()
    or provider_id = public.current_provider_id()
    or public.is_request_driver(request_assignments.request_id)
  );
