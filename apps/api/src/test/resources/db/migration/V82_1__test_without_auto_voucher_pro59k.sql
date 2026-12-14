-- Test DB only: PRO59K (V82) is auto-applied to every Pro 3-month order until 20/12/2026, so tests that run on the real
-- clock would price PRO_3M at 59k instead of the list price. Turn it off here; a test that needs an auto voucher inserts
-- its own (VoucherTest does with RAMAT).
update pro_voucher set active = false where code = 'PRO59K';
