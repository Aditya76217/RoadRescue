-- ============================================================================
-- RoadRescue – Migration 003: Haversine Formula & Atomic Matching RPCs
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
