-- Test database only (src/test/resources): V40 schedules the 13/12/2026 prices and the 1-month plan by the wall clock,
-- so the shared test suite would change behaviour on that date. Tests start from the pre-switch plans; PricingTest
-- sets the schedule itself and moves an injected clock across it.
update pro_plan set next_price_vnd = null, next_price_from = null;
update pro_plan set active = false where code = 'PRO_1M';
