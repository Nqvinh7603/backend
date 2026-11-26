-- Content status: posts and interview questions stay Markdown in Git; the admin console overrides how each one is
-- shown (published / hidden / members-only, featured, scheduled publish) without a redeploy.
-- V10: V8 (community) and V9 (code runner) are taken by parallel branches.

insert into permission (key, description) values ('content.manage', 'Publish, hide or feature posts and questions');

insert into role_permission (role_id, permission_key)
select r.id, 'content.manage' from role r where r.key in ('OWNER', 'ADMIN');

-- Catalog: a copy of the Markdown metadata, pushed by the web app whenever its build differs from catalog_hash.
-- It exists so the admin table can filter and page in SQL (keyset); the web app stays the source of truth.
-- One row per item (both languages): title_* is null when that language has no file.
create table content_item (
    content_type     varchar(16)  not null constraint content_item_type_check check (content_type in ('post', 'question')),
    slug             varchar(200) not null,
    title_vi         varchar(300),
    title_en         varchar(300),
    group_key        varchar(64)  not null, -- roadmap stage of a post, topic of a question
    group_label      varchar(200) not null,
    sort_date        timestamptz  not null, -- post date; questions use the epoch
    sort_title       varchar(300) not null, -- lower(title_vi, else title_en): the keyset key for "title" order
    fm_status        varchar(16)  constraint content_item_fm_status_check check (fm_status in ('published', 'hidden', 'members')),
    fm_featured      boolean      not null default false,
    fm_publish_at    timestamptz,
    primary key (content_type, slug),
    constraint content_item_has_language check (title_vi is not null or title_en is not null)
);

-- Keyset orders (newest / title) and the indexed filters (type, group, language).
create index content_item_date_ix on content_item (sort_date desc, content_type desc, slug desc);
create index content_item_title_ix on content_item (sort_title, content_type, slug);
create index content_item_group_ix on content_item (content_type, group_key);
create index content_item_no_en_ix on content_item (content_type) where title_en is null;
create index content_item_no_vi_ix on content_item (content_type) where title_vi is null;

-- Overrides. lang '*' applies to both languages; a 'vi' / 'en' row overrides it field by field (null = inherit).
-- No foreign key to content_item: an override must survive a catalog sync that briefly lacks the item.
create table content_status (
    content_type varchar(16)  not null constraint content_status_type_check check (content_type in ('post', 'question')),
    slug         varchar(200) not null,
    lang         varchar(2)   not null constraint content_status_lang_check check (lang in ('*', 'vi', 'en')),
    status       varchar(16)  constraint content_status_status_check check (status in ('published', 'hidden', 'members')),
    featured     boolean,
    publish_at   timestamptz,
    updated_by   bigint references app_user (id) on delete set null,
    updated_at   timestamptz  not null default now(),
    primary key (content_type, slug, lang),
    constraint content_status_not_empty check (status is not null or featured is not null or publish_at is not null)
);

create index content_status_status_ix on content_status (status, content_type) where lang = '*';
create index content_status_publish_ix on content_status (publish_at) where publish_at is not null;
create index content_status_updated_ix on content_status (updated_at desc);

-- One row: revision goes up on every change (web instances compare it to know when to revalidate),
-- catalog_hash is the hash of the last catalog the web pushed.
create table content_state (
    id           int         primary key default 1 constraint content_state_single check (id = 1),
    revision     bigint      not null default 0,
    catalog_hash varchar(64),
    catalog_at   timestamptz
);
insert into content_state (id) values (1);

-- Cloudflare caches public HTML for guests (edge TTL up to 30 days), so a status change must also purge the URLs
-- that show the item. Outbox: rows are written in the same transaction as the change and sent after not_before
-- (a short delay so every web instance has revalidated first; otherwise the edge would re-cache the stale page).
-- One row per URL: enqueueing a URL that is already waiting only pushes its time back.
create table cdn_purge (
    id          bigint generated always as identity primary key,
    url         varchar(1000) not null constraint cdn_purge_url_uq unique,
    not_before  timestamptz   not null,
    attempts    int           not null default 0,
    last_error  varchar(1000),
    created_at  timestamptz   not null default now()
);
create index cdn_purge_due_ix on cdn_purge (not_before);

-- Scheduled publishes also purge: a job enqueues items whose publish time fell in (schedule_checked_at, now].
alter table content_state add column schedule_checked_at timestamptz not null default now();
