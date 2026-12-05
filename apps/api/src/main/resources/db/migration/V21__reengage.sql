-- Re-engagement mail (05/12/2026): one email, ever, to a verified member without Pro who has been inactive for a few
-- days. Expand-only: a new nullable column and a new table; an older API image ignores both (blue-green safe).

-- Opted out of marketing mail (new-post newsletter, re-engagement). Set by the one-click unsubscribe link of any
-- marketing mail, or by switching the newsletter off on /me; cleared by switching it back on. Null = may be mailed.
alter table app_user add column marketing_opt_out_at timestamptz;

-- Members who already used an unsubscribe link (and did not undo it) keep their choice.
update app_user u set marketing_opt_out_at = a.at
from (select distinct on (actor_id) actor_id, action, at
      from audit_log
      where action in ('newsletter.unsubscribe', 'newsletter.resubscribe') and actor_id is not null
      order by actor_id, at desc, id desc) a
where a.actor_id = u.id and a.action = 'newsletter.unsubscribe' and not u.notify_new_posts;

-- One row per member who got the mail: the primary key is the "at most once, ever" guarantee (the sender claims the
-- row with insert ... on conflict do nothing in the same transaction that queues the mail). sent_at drives the
-- hourly cap. pending_step: the first onboarding step not done when it was sent (answer|code|simulation, '' = none).
create table reengage_mail (
    user_id      bigint       primary key references app_user (id) on delete cascade,
    sent_at      timestamptz  not null default now(),
    question     varchar(200) not null,
    pending_step varchar(16)  not null default ''
        constraint reengage_mail_step_check check (pending_step in ('', 'answer', 'code', 'simulation'))
);

create index reengage_mail_sent_ix on reengage_mail (sent_at);
