-- V57: finer permissions derived from the admin endpoints, two more built-in roles. Every role keeps exactly what it
-- could do before: a new permission is granted to each role that held the coarse one it was split from.

insert into permission (key, description) values
    ('orders.view', 'See orders, Pro requests, transfers and alerts'),
    ('plans.manage', 'Change plans, the launch promo, vouchers and gift codes'),
    ('users.detail', 'Read one member''s private activity summary'),
    ('users.impersonate', 'Sign in as a member (support)');

update permission set description = 'Read activity, sources, funnel, referrals and level-test boards'
where key = 'analytics.read';

-- analytics.read (was reserved) now guards what users.read used to: activity, sources, funnel, referrals, level test.
insert into role_permission (role_id, permission_key)
select role_id, 'analytics.read' from role_permission where permission_key = 'users.read'
on conflict do nothing;

-- members.approve was also the key to every Pro screen: reading moves to orders.view, plans and codes to plans.manage.
insert into role_permission (role_id, permission_key)
select rp.role_id, p.key from role_permission rp cross join (values ('orders.view'), ('plans.manage')) as p (key)
where rp.permission_key = 'members.approve'
on conflict do nothing;

-- Owner-only by design (were hasRole('OWNER')): the code refuses to grant them to any other role.
insert into role_permission (role_id, permission_key)
select r.id, p.key from role r cross join (values ('users.detail'), ('users.impersonate')) as p (key)
where r.key = 'OWNER'
on conflict do nothing;

-- OWNER holds every permission (RoleAdministrationTest checks it stays so).
insert into role_permission (role_id, permission_key)
select r.id, p.key from role r cross join permission p where r.key = 'OWNER'
on conflict do nothing;

-- Built-in roles: MODERATOR (comments and contributions) and CONTRIBUTOR (content editing, reserved for the editor).
-- A custom role that already uses one of these keys is left as it is.
insert into role (key, name, description, rank, system) values
    ('MODERATOR', 'Moderator', 'Reviews reported comments and reader contributions', 40, true),
    ('CONTRIBUTOR', 'Contributor', 'Writes and edits content', 20, true)
on conflict (key) do nothing;

insert into role_permission (role_id, permission_key)
select r.id, p.key from role r join (values ('MODERATOR', 'comments.moderate'), ('MODERATOR', 'contributions.review'),
    ('CONTRIBUTOR', 'content.edit')) as p (role_key, key) on p.role_key = r.key
where r.system
on conflict do nothing;
