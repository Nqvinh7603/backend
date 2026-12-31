-- Test DB only: NAMMOI2027 (V105) is auto-applied to PRO_3M and every Max order 01–10/01/2027, so tests that run on the
-- real clock would price them 20% lower in those days. Turn it off here, like NOEL69K (V84_1); NewYearVoucherTest turns
-- it on and chooses the time.
update pro_voucher set active = false where code = 'NAMMOI2027';
