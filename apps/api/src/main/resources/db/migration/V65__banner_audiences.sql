-- Site banner audiences (12/12/2026): each kind of viewer sees its own banner (guests, free members, Pro, Max).
-- Existing rows target everyone, so nothing changes until an admin narrows them. The rule "one active banner" becomes
-- "one active banner per audience at any moment" (overlapping windows only); the API checks it under an advisory lock,
-- so the single-active unique index goes. Blue-green safe: an older API ignores the column (its inserts get the
-- default) and still turns every other banner off itself before activating one.
alter table site_banner add column audiences varchar(8)[] not null default '{GUEST,FREE,PRO,MAX}'
    constraint site_banner_audiences_check check (
        cardinality(audiences) between 1 and 4 and audiences <@ '{GUEST,FREE,PRO,MAX}'::varchar(8)[]);

drop index site_banner_one_active_uq;
