-- ============================================================================
-- RoadRescue – Migration 006: Fix PostgreSQL format() specifier in assign_nearest_provider
-- PostgreSQL format() only supports %s/%I/%L, not %.2f.
-- ============================================================================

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

  update public.request_assignments
  set status = 'timed_out',
      responded_at = now()
  where request_id = p_request_id
    and status = 'offered'
    and expires_at <= now();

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

-- Also enable Supabase Realtime on Admin/Provider operational tables
do $$
declare
  tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array[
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
