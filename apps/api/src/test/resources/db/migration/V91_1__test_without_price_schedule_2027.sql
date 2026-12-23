-- Test database only: V91 schedules the 01/01/2027 prices and the end of lifetime sales by the wall clock, so the shared
-- suite would change behaviour on that date (like V40_1). Prices2027Test and Prices2027MigrationTest set the schedule
-- themselves and choose the time.
update pro_plan set next_price_vnd = null, next_price_from = null, available_until = null;
