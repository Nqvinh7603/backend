-- RBAC (NIST core + hierarchical via rank + constraints in code). Permissions mirror the Permission enum.
create table permission (
    key         varchar(64) primary key,
    description varchar(255) not null
);

insert into permission (key, description) values
    ('users.read', 'List and view users'),
    ('users.manage', 'Enable or disable users'),
    ('roles.assign', 'Assign roles to users'),
    ('roles.manage', 'Create, edit and delete custom roles'),
    ('invites.manage', 'Create, list and revoke invites'),
    ('contributions.review', 'Review reader contributions'),
    ('settings.manage', 'Change site settings'),
    ('audit.read', 'Read the audit log'),
    ('content.edit', 'Edit content (reserved)'),
    ('analytics.read', 'Read analytics (reserved)');

-- rank orders roles (hierarchy): you can only manage roles and users ranked below you. 100 is OWNER only.
create table role (
    id          bigint generated always as identity primary key,
    key         varchar(32)  not null unique constraint role_key_format check (key ~ '^[A-Z][A-Z0-9_]{1,31}$'),
    name        varchar(64)  not null,
    description varchar(500) not null default '',
    rank        int          not null constraint role_rank_range check (rank between 0 and 100),
    system      boolean      not null default false,
    created_at  timestamptz  not null default now(),
    updated_at  timestamptz  not null default now(),
    constraint role_rank_100_is_owner check (rank < 100 or key = 'OWNER')
);

insert into role (key, name, description, rank, system) values
    ('OWNER', 'Owner', 'Everything; granted only through OWNER_EMAILS', 100, true),
    ('ADMIN', 'Admin', 'Runs the site; cannot touch owners', 80, true),
    ('EDITOR', 'Editor', 'Reviews contributions and edits content', 50, true),
    ('MEMBER', 'Member', 'Signed-in reader', 10, true);

create table role_permission (
    role_id        bigint      not null references role (id) on delete cascade,
    permission_key varchar(64) not null references permission (key),
    primary key (role_id, permission_key)
);

insert into role_permission (role_id, permission_key)
select r.id, p.key from role r cross join permission p where r.key in ('OWNER', 'ADMIN');

insert into role_permission (role_id, permission_key)
select r.id, p.key from role r join permission p on p.key in ('contributions.review', 'content.edit')
where r.key = 'EDITOR';

-- One role per user; existing enum values map 1:1 onto the system roles.
alter table app_user add column role_id bigint references role (id);
update app_user u set role_id = r.id from role r where r.key = u.role;
alter table app_user alter column role_id set not null;
alter table app_user drop column role;
create index app_user_role_ix on app_user (role_id);

-- Invites point at a role; deleting a custom role nulls it on finished invites (pending ones block the delete).
alter table invite add column role_id bigint references role (id) on delete set null;
update invite i set role_id = r.id from role r where r.key = i.role;
alter table invite drop column role;
create index invite_role_ix on invite (role_id);
