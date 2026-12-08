-- "Online now", Messenger-style (08/12/2026): the signed-in web app sends a heartbeat about every 60 s while the tab is
-- visible. Online = last heartbeat within 2 minutes.
--
--   user_presence   one row per user: the last heartbeat. A table of its own (not an app_user column) so the
--                   once-a-minute write never rewrites the wide app_user row, and the presence module stays away from the
--                   user module's JPA entity. At most one write per user per heartbeat (upsert ... where last_seen_at < now - 50 s).
--
-- Expand-only (blue-green safe): a new table no older image reads.
create table user_presence (
    user_id      bigint      primary key references app_user (id) on delete cascade,
    last_seen_at timestamptz not null
);

-- "Online now" counts (home page, admin overview) and the people table's online filter scan a time range.
create index user_presence_seen_ix on user_presence (last_seen_at);
