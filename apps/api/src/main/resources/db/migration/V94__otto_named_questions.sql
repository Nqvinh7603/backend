-- V94: admins may see who asked Otto (owner's decision, 25/12/2026), only for questions sent from a chat that says so.
-- Every earlier question was asked under "anonymous samples": it keeps named = false and is purged after 30 days.
alter table otto_message add column named boolean not null default false;
