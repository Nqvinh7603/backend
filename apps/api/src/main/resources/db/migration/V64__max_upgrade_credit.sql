-- Max upgrade credit (owner decision 12/12/2026): a member with paid Pro left who buys Max gets that Pro's remaining
-- value off the Max price (MaxCredit), and the credited Pro is used up when the order is paid instead of resuming after
-- Max. credit_vnd: what the credit took off this order's amount (after the best Max discount, floored at the minimum
-- price; any rest was forfeited); credit_days: paid Pro days credited; credit_entitlements: the credited entitlement
-- rows, ended at the Max start (or revoked when they start later) on confirmation. 0 / null = no credit.
alter table payment_order
    add column credit_vnd          integer  not null default 0 constraint payment_order_credit_check check (credit_vnd >= 0),
    add column credit_days         integer  not null default 0,
    add column credit_entitlements bigint[];

-- Unpaid Pro that queued behind credited Pro now resumes right after Max: it may move by less than the Max length,
-- or even earlier. Any non-zero move is logged.
alter table entitlement_shift drop constraint entitlement_shift_positive;
alter table entitlement_shift add constraint entitlement_shift_nonzero check (shift_seconds <> 0);
