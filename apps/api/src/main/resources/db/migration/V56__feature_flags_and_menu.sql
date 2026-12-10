-- V56 (V49 skipped; V50-V52 belong to other branches). Who sees each unreleased feature, and the sidebar menu, move
-- from env vars and code into two tables the owner edits in /admin/access. The Flag enum and the menu seed below are
-- the catalogue: a test keeps the rows and the enum equal.

-- Audience of a feature: OFF < OWNER < STAFF < MAX < PRO < MEMBER < EVERYONE (each includes the ones before it).
create table feature_flag (
    key        varchar(40)  primary key constraint feature_flag_key_format check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
    audience   varchar(16)  not null constraint feature_flag_audience_check
        check (audience in ('OFF', 'OWNER', 'STAFF', 'MAX', 'PRO', 'MEMBER', 'EVERYONE')),
    note       varchar(500) not null default '',
    updated_by bigint references app_user (id) on delete set null,
    updated_at timestamptz  not null default now()
);

-- Today's behaviour: Review PR, incident labs and notebooks owner-only; level test owners and admins (now: every staff
-- role); Max as stored by the old switch (STAFF = preview for staff with the Pro bypass, EVERYONE = launched).
insert into feature_flag (key, audience) values
    ('review_pr', 'OWNER'),
    ('incident_labs', 'OWNER'),
    ('notebook', 'OWNER'),
    ('level_test', 'STAFF'),
    ('pro_max', coalesce((select case when enabled then 'EVERYONE' else 'STAFF' end from pro_max_launch where id = 1),
        'STAFF'));

-- The switch now lives in feature_flag; pro_max_launch keeps the first launch time (start of the launch offer).
alter table pro_max_launch drop column enabled;

insert into permission (key, description) values
    ('features.manage', 'Choose who sees each unreleased feature and launch it'),
    ('menu.manage', 'Order, hide and badge the items of the sidebar menu');

insert into role_permission (role_id, permission_key)
select r.id, p.key from role r cross join permission p
where r.key = 'OWNER' and p.key in ('features.manage', 'menu.manage');

-- The learning and "mine" groups of the sidebar (the admin group is derived from permissions in code, so it can never
-- hide the way back to this screen). How an item lights up (path prefixes) stays in the web code, keyed by `key`.
create table menu_item (
    key                 varchar(40)  primary key constraint menu_item_key_format check (key ~ '^[a-z][a-z0-9-]{1,39}$'),
    group_key           varchar(16)  not null constraint menu_item_group_check check (group_key in ('main', 'mine')),
    label_vi            varchar(60)  not null,
    label_en            varchar(60)  not null,
    path                varchar(200) not null constraint menu_item_path_format check (path ~ '^/'),
    icon                varchar(40)  not null,
    sort_order          int          not null,
    visible             boolean      not null default true,
    badge               varchar(8) constraint menu_item_badge_check check (badge in ('NEW', 'BETA')),
    audience            varchar(16)  not null default 'EVERYONE' constraint menu_item_audience_check
        check (audience in ('OFF', 'OWNER', 'STAFF', 'MAX', 'PRO', 'MEMBER', 'EVERYONE')),
    required_flag       varchar(40) references feature_flag (key),
    required_permission varchar(64) references permission (key),
    updated_by          bigint references app_user (id) on delete set null,
    updated_at          timestamptz  not null default now()
);

create index menu_item_group_order_ix on menu_item (group_key, sort_order, key);

insert into menu_item (key, group_key, label_vi, label_en, path, icon, sort_order, required_flag) values
    ('today', 'main', 'Hôm nay', 'Today', '/', 'sun', 10, null),
    ('roadmap', 'main', 'Lộ trình', 'Roadmap', '/roadmap/', 'map', 20, null),
    ('posts', 'main', 'Bài viết', 'Posts', '/posts/', 'library-big', 30, null),
    ('interview', 'main', 'Phỏng vấn', 'Interview', '/interview/', 'messages-square', 40, null),
    ('notebook', 'main', 'Sổ tay', 'Notebook', '/notebooks/', 'notebook-pen', 50, 'notebook'),
    ('level-test', 'main', 'Kiểm tra trình độ', 'Level test', '/level-test/', 'gauge', 60, 'level_test'),
    ('simulations', 'main', 'Mô phỏng', 'Simulations', '/architecture/', 'network', 70, null),
    ('exercises', 'main', 'Bài tập', 'Exercises', '/project/', 'code', 80, null),
    ('incident-labs', 'main', 'Sự cố production', 'Incident labs', '/incident-labs/', 'siren', 90, 'incident_labs'),
    ('resources', 'main', 'Kho tài nguyên', 'Resources', '/resources/', 'book-marked', 100, null),
    ('vocab', 'main', 'Từ vựng', 'Vocabulary', '/vocab/', 'languages', 110, null),
    ('progress', 'mine', 'Tiến độ', 'Progress', '/me/', 'trending-up', 10, null),
    ('saved', 'mine', 'Đã lưu', 'Saved', '/me/saved/', 'bookmark', 20, null),
    ('boards', 'mine', 'Bảng của tôi', 'My boards', '/me/boards/', 'square-kanban', 30, null),
    ('projects', 'mine', 'Dự án của tôi', 'My projects', '/me/projects/', 'folder-git', 40, null),
    ('invite', 'mine', 'Mời bạn bè', 'Invite friends', '/me/invite/', 'gift', 50, null),
    ('contributions', 'mine', 'Đóng góp', 'Contributions', '/me/contributions/', 'hand-heart', 60, null),
    ('leaderboard', 'mine', 'Bảng xếp hạng', 'Leaderboard', '/leaderboard/', 'trophy', 70, null);
