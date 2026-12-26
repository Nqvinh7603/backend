-- V98: joining a course (owner decision 26/12/2026: "như Udemy, để biết bao nhiêu người tham gia và những ai").
-- via: how the member got in when they joined. BOUGHT replaces any earlier value. TRIAL: a signed-in member who opened the
-- free chapter of a paid course. STAFF is left out of every count.
-- Expand-only: an older image never reads this table.
create table course_enrollment (
    user_id      bigint      not null references app_user (id) on delete cascade,
    course       varchar(32) not null references course (slug) on delete cascade,
    via          varchar(8)  not null constraint course_enrollment_via_check check (via in ('FREE', 'BOUGHT', 'MAX', 'TRIAL', 'STAFF')),
    joined_at    timestamptz not null default now(),
    last_chapter smallint,
    last_read_at timestamptz,
    primary key (user_id, course)
);
create index course_enrollment_course_ix on course_enrollment (course, joined_at desc);

insert into course_enrollment (user_id, course, via, joined_at)
select user_id, course, 'BOUGHT', created_at from course_entitlement
on conflict do nothing;

insert into course_enrollment (user_id, course, via, joined_at)
select p.user_id, p.course, case when c.plan_code is null then 'FREE' else 'TRIAL' end, min(p.done_at)
from course_progress p join course c on c.slug = p.course
group by p.user_id, p.course, c.plan_code
on conflict do nothing;
