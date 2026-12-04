-- ============================================================================
-- RoadRescue – Migration 004: Default Service Categories Seed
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
