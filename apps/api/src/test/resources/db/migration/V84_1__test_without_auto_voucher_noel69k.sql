-- Test DB only: NOEL69K (V84) is auto-applied to every Pro 3-month order 21–27/12/2026, so tests that run on the real
-- clock would price PRO_3M at 69k instead of the list price. Turn it off here, like PRO59K (V82_1).
update pro_voucher set active = false where code = 'NOEL69K';
