-- Newsletter: opt-in email when a new post is published.
-- V7 (not V6): V6 is reserved by the unmerged feat/api-hardening branch (V6__locks_and_indexes.sql).

-- Opt-in, off for everyone who exists today; locale picks the language of mails that are not a reply to a request.
alter table app_user add column notify_new_posts boolean not null default false;
alter table app_user add column locale varchar(2) not null default 'vi'
    constraint app_user_locale_check check (locale in ('vi', 'en'));
create index app_user_subscribers_ix on app_user (id) where notify_new_posts and status = 'ACTIVE';

insert into permission (key, description) values ('newsletter.send', 'Email subscribers about new posts');

insert into role_permission (role_id, permission_key)
select r.id, 'newsletter.send' from role r where r.key in ('OWNER', 'ADMIN');

-- One campaign per post (slug is unique: a post is announced at most once). The web owns the posts, so the
-- campaign keeps the metadata it was sent with. Counts are copied from mail_outbox once every row is final,
-- because the outbox purges finished rows after 30 days.
create table newsletter_campaign (
    id           bigint generated always as identity primary key,
    post_slug    varchar(200)  not null constraint newsletter_campaign_slug_uq unique,
    title        varchar(300)  not null,
    post_url     varchar(1000) not null,
    sent_by      bigint references app_user (id) on delete set null,
    created_at   timestamptz   not null default now(),
    recipients   int           not null,
    sent_count   int,
    failed_count int,
    finished_at  timestamptz
);

-- Bulk mail: rows of a campaign go out under the daily cap; transactional mail (campaign_id null) never waits.
alter table mail_outbox add column campaign_id bigint references newsletter_campaign (id) on delete set null;
-- RFC 8058 one-click unsubscribe URL, sent as List-Unsubscribe (+ List-Unsubscribe-Post) when present.
alter table mail_outbox add column list_unsubscribe varchar(1000);

create index mail_outbox_campaign_ix on mail_outbox (campaign_id, status) where campaign_id is not null;
create index mail_outbox_bulk_sent_ix on mail_outbox (sent_at) where campaign_id is not null and status = 'SENT';
