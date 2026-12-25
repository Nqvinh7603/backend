-- V96: the bell in the header (owner, 25/12/2026: "mail may be missed"). One row per member and thing that happened: every mail
-- the member gets (except sign-in and password mail), and replies to their comments. Kept 90 days.
create table notification (
    id         bigserial primary key,
    user_id    bigint       not null references app_user (id) on delete cascade,
    category   varchar(16)  not null constraint notification_category check (category in ('ACCOUNT', 'STUDY', 'NEWS', 'COMMUNITY', 'STAFF')),
    kind       varchar(40)  not null,
    title      varchar(300) not null,
    body       varchar(300),
    href       varchar(500) constraint notification_href_own_site check (href like '/%' and href not like '//%'),
    comment_id bigint references comment (id) on delete cascade,
    source_key varchar(80)  not null,
    created_at timestamptz  not null,
    read_at    timestamptz,
    -- the same mail or comment never rings twice, whatever is retried
    constraint notification_once unique (user_id, source_key)
);

create index notification_user_ix on notification (user_id, id desc);
create index notification_unread_ix on notification (user_id) where read_at is null;
create index notification_created_ix on notification (created_at);
create index notification_comment_ix on notification (comment_id) where comment_id is not null;

-- What a member switched off. No row = on.
create table notification_mute (
    user_id  bigint      not null references app_user (id) on delete cascade,
    category varchar(16) not null constraint notification_mute_category check (category in ('STUDY', 'NEWS', 'COMMUNITY', 'STAFF')),
    primary key (user_id, category)
);

-- Replies from before the bell existed: their readers were never told.
insert into notification (user_id, category, kind, title, body, href, comment_id, source_key, created_at)
select p.author_id, 'COMMUNITY', 'comment_reply',
       case when u.locale = 'en' then 'New reply to your comment' else 'Bình luận của bạn có trả lời mới' end,
       left(regexp_replace(c.body, '\s+', ' ', 'g'), 200),
       case when u.locale = 'en' then '/en' else '' end
         || case c.target_type when 'POST' then '/posts/' || c.target_key
                               else '/interview/kb/' || substring(c.target_key from 4) end || '/#comment-' || c.id,
       c.id, 'comment:' || c.id, c.created_at
from comment c
join comment p on p.id = c.parent_id
join app_user u on u.id = p.author_id
where c.status = 'VISIBLE' and p.status = 'VISIBLE' and p.author_id <> c.author_id
  and c.created_at > now() - interval '30 days';
