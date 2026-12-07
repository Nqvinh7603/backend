-- V34. Self-service account deletion (07/12/2026): DELETE /api/me/account erases the member's app_user row; most
-- tables go with it (on delete cascade). Three links must outlive the account instead of being erased or blocking it:
--   payment_order.user_id    orders are kept for accounting (code, plan, amount, dates, status); the link is nulled
--   referral.referred_user_id the referrer's rewarded rows still count toward their 60-day and monthly caps, so a
--                             deleted friend cannot reset them; the link is nulled
--   invite.invited_by / accepted_by  had no on-delete action (a former admin who sent invites could not be deleted)
-- Expand-only: an older image never writes null there and its inner joins simply skip anonymised orders.

alter table payment_order alter column user_id drop not null;
alter table referral alter column referred_user_id drop not null;
alter table invite alter column invited_by drop not null;

-- Drops the foreign key of table.column whatever it was named, then adds it back with ON DELETE SET NULL.
do $$
declare
    fk record;
begin
    for fk in
        select c.conname, t.relname as tab, a.attname as col
        from pg_constraint c
        join pg_class t on t.oid = c.conrelid
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
        where c.contype = 'f' and c.confrelid = 'app_user'::regclass
          and (t.relname, a.attname) in (('payment_order', 'user_id'), ('referral', 'referred_user_id'),
                                        ('invite', 'invited_by'), ('invite', 'accepted_by'))
    loop
        execute format('alter table %I drop constraint %I', fk.tab, fk.conname);
        execute format('alter table %I add constraint %I foreign key (%I) references app_user (id) on delete set null',
                       fk.tab, fk.tab || '_' || fk.col || '_fkey', fk.col);
    end loop;
end $$;

-- A member's orders (anonymised at deletion, listed in the admin person detail) without scanning every order.
create index if not exists payment_order_user_ix on payment_order (user_id) where user_id is not null;
