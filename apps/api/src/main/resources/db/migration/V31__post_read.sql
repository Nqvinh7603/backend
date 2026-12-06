-- V31. Expand-only. Read counter per post (06/12/2026): one row per reader, post and Vietnam day, written by a beacon
-- from the post page (pages are edge-cached, so the server never sees the page view itself). Guests count too. No raw
-- IP or visitor id is stored: both are keyed hashes that also mix in the day, so a reader cannot be linked across days.
create table post_read (
    id           bigint generated always as identity primary key,
    slug         varchar(200) not null constraint post_read_slug_format check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
    day          date         not null,
    visitor_hash char(64)     not null,
    ip_hash      char(64)     not null,
    first_at     timestamptz  not null default now(),
    constraint post_read_once_per_day unique (slug, day, visitor_hash)
);

-- Per-IP daily cap (one address cannot inflate the counts) and the purge of old days.
create index post_read_day_ip_ix on post_read (day, ip_hash);

-- Totals the public endpoint serves, rolled up from post_read every few minutes (never counted per request).
create table post_read_total (
    slug       varchar(200) primary key,
    total      bigint      not null default 0,
    updated_at timestamptz not null default now()
);

-- Single-row watermark of the rollup: post_read rows with id <= last_id are already in post_read_total.
create table post_read_rollup (
    id        smallint primary key default 1 constraint post_read_rollup_single check (id = 1),
    last_id   bigint not null default 0,
    rolled_at timestamptz
);
insert into post_read_rollup (id, last_id) values (1, 0);
