-- Where members come from (02/12/2026, owner: "mục đích chính là tăng user cho web"). The web proxy keeps the first
-- source of a browser in a cookie (sr_src, 30 days): ?ref=threads|fb|unikorn|… or the referring site, else direct.
-- landing_daily: unique visitors per source and day (one count per browser per 30 days, bots and prefetch excluded).
create table landing_daily (
    day      date        not null,
    source   varchar(40) not null,
    visitors int         not null default 0 constraint landing_daily_visitors_check check (visitors >= 0),
    primary key (day, source)
);

-- signup_source: the first source of a member, set once on their first signed-in request after creating the account.
create table signup_source (
    user_id    bigint      primary key references app_user (id) on delete cascade,
    source     varchar(40) not null,
    created_at timestamptz not null default now()
);

create index signup_source_source_idx on signup_source (source, created_at);
