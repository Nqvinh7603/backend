-- Sổ tay (notebooks, owner decision 09/12/2026): concise theory cheat sheets sold one by one as lifetime purchases,
-- never part of Pro or Max. V52 (V49 is skipped on purpose; V50 / V51 belong to other branches).
--
-- Model: a notebook is a row of pro_plan (same price list, admin plan editor, cache, VietQR order, SePay webhook and
-- confirm flow as every plan). pro_plan.notebook names what the plan sells: a notebook id, or 'all' (the combo of all
-- six). A paid order of such a plan grants notebook_entitlement rows (permanent), never Pro / Max time.
--
-- Expand-only (blue-green safe; a rollback runs the older image on this schema):
--   * tier stays 'PRO' on the new plan and order rows: an older image maps tier with valueOf, so a new tier value
--     would break its price list. The notebook column is what marks a notebook plan / order for the new image.
--   * available_from is far in the future on notebook plans: an older image (which knows no notebook column) never
--     lists them or opens an order for them. The new image ignores available_from on notebook plans.
--   * notebook orders snapshot months = 0 and days = 0: an older image confirming one (rollback + webhook) fails the
--     entitlement period check instead of granting Pro time, and the bank feed retries once the new image is back.

alter table pro_plan add column notebook varchar(32)
    constraint pro_plan_notebook_format check (notebook ~ '^[a-z0-9][a-z0-9-]{1,31}$');

alter table payment_order add column notebook varchar(32)
    constraint payment_order_notebook_format check (notebook ~ '^[a-z0-9][a-z0-9-]{1,31}$');

insert into pro_plan (code, name_vi, name_en, price_vnd, months, sort_order, notebook, available_from) values
    ('NB_JAVA_CORE', 'Sổ tay Java Core', 'Java Core notebook', 49000, 1, 20, 'java-core', timestamptz '9999-01-01 00:00:00+00'),
    ('NB_CONCURRENCY', 'Sổ tay Java Concurrency', 'Java Concurrency notebook', 59000, 1, 21, 'java-concurrency', timestamptz '9999-01-01 00:00:00+00'),
    ('NB_DATABASE', 'Sổ tay Database', 'Database notebook', 49000, 1, 22, 'database', timestamptz '9999-01-01 00:00:00+00'),
    ('NB_SPRING', 'Sổ tay Spring', 'Spring notebook', 59000, 1, 23, 'spring', timestamptz '9999-01-01 00:00:00+00'),
    ('NB_SYSTEM_DESIGN', 'Sổ tay System Design', 'System Design notebook', 79000, 1, 24, 'system-design', timestamptz '9999-01-01 00:00:00+00'),
    ('NB_DOCKER_DEVOPS', 'Sổ tay Docker & DevOps', 'Docker & DevOps notebook', 39000, 1, 25, 'docker-devops', timestamptz '9999-01-01 00:00:00+00'),
    ('NB_ALL', 'Trọn bộ 6 sổ tay', 'All 6 notebooks', 199000, 1, 26, 'all', timestamptz '9999-01-01 00:00:00+00')
on conflict (code) do nothing;

-- Notebooks a member owns, forever (one row per member and notebook: the primary key is the "never twice" rule).
--   source  PAYMENT (a confirmed order, order_id set) | MANUAL (an admin grant)
create table notebook_entitlement (
    user_id    bigint       not null references app_user (id) on delete cascade,
    notebook   varchar(32)  not null constraint notebook_entitlement_format check (notebook ~ '^[a-z0-9][a-z0-9-]{1,31}$'),
    source     varchar(16)  not null constraint notebook_entitlement_source_check check (source in ('PAYMENT', 'MANUAL')),
    order_id   bigint references payment_order (id) on delete set null,
    granted_by bigint references app_user (id) on delete set null,
    note       varchar(500),
    created_at timestamptz  not null default now(),
    primary key (user_id, notebook)
);

create index notebook_entitlement_list_ix on notebook_entitlement (created_at desc);
