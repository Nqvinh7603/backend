-- Courses (owner decision 23/12/2026): the e-wallet course is bought once and kept forever, like a notebook, but it is
-- not a notebook (never in the 179k combo). It is also open while a Max period bought as MAX_3M or MAX_12M runs.
-- This file holds no course text: chapters and zips are uploaded by an admin (PUT /api/admin/courses/...).
--
-- Expand-only (blue-green safe), same reasons as V52:
--   * tier stays 'PRO' on the plan and its orders; pro_plan.course / payment_order.course mark them for the new image.
--   * available_from is far in the future, so an older image never lists or sells the plan. The new image ignores it on
--     course plans: who may buy is decided by the 'course' feature flag.
--   * course orders store months = 0 and days = 0, so an older image can never turn one into Pro time.

alter table pro_plan add column course varchar(32)
    constraint pro_plan_course_format check (course ~ '^[a-z0-9][a-z0-9-]{1,31}$');

alter table payment_order add column course varchar(32)
    constraint payment_order_course_format check (course ~ '^[a-z0-9][a-z0-9-]{1,31}$');

insert into pro_plan (code, name_vi, name_en, price_vnd, months, sort_order, course, available_from) values
    ('COURSE_EWALLET', 'Khoá học Xây ví điện tử', 'E-wallet course (in Vietnamese)', 99000, 1, 40, 'ewallet',
     timestamptz '9999-01-01 00:00:00+00')
on conflict (code) do nothing;

-- list_price_vnd: the regular price shown next to the early price (pro_plan.price_vnd, edited in /admin/plans).
-- included_plans: Max plans whose paid period also opens the course while it runs.
create table course (
    slug             varchar(32)  primary key constraint course_slug_format check (slug ~ '^[a-z0-9][a-z0-9-]{1,31}$'),
    title            varchar(160) not null,
    plan_code        varchar(32)  not null references pro_plan (code),
    list_price_vnd   int          not null,
    included_plans   text[]       not null default '{}',
    planned_chapters smallint     not null
);

insert into course (slug, title, plan_code, list_price_vnd, included_plans, planned_chapters)
values ('ewallet', 'Xây ví điện tử từ đầu tới deploy', 'COURSE_EWALLET', 149000, '{MAX_3M,MAX_12M}', 14);

-- diagrams: {"<diagram key>": "<svg>"}, drawn from the chapter's Mermaid blocks by the upload script.
create table course_chapter (
    course     varchar(32)  not null references course (slug) on delete cascade,
    number     smallint     not null constraint course_chapter_number_check check (number between 1 and 99),
    title      varchar(160) not null,
    summary    varchar(400) not null default '',
    duration   varchar(40)  not null default '',
    free       boolean      not null default false,
    published  boolean      not null default false,
    body       text         not null,
    diagrams   jsonb        not null default '{}',
    updated_at timestamptz  not null default now(),
    updated_by bigint references app_user (id) on delete set null,
    primary key (course, number),
    -- Only chapter 1 is free: a slip in an upload cannot open a paid chapter.
    constraint course_chapter_free_check check (not free or number = 1)
);

create table course_file (
    course      varchar(32)  not null,
    chapter     smallint     not null,
    kind        varchar(10)  not null constraint course_file_kind_check check (kind in ('starter', 'solution')),
    name        varchar(120) not null,
    size        int          not null,
    sha256      char(64)     not null,
    content     bytea        not null constraint course_file_size_check check (octet_length(content) between 1 and 5242880),
    uploaded_at timestamptz  not null default now(),
    uploaded_by bigint references app_user (id) on delete set null,
    primary key (course, chapter, kind),
    foreign key (course, chapter) references course_chapter (course, number) on delete cascade
);
-- Zips are compressed already.
alter table course_file alter column content set storage external;

-- Who bought a course, forever (the primary key is the "never twice" rule).
create table course_entitlement (
    user_id    bigint      not null references app_user (id) on delete cascade,
    course     varchar(32) not null references course (slug),
    order_id   bigint references payment_order (id) on delete set null,
    granted_by bigint references app_user (id) on delete set null,
    created_at timestamptz not null default now(),
    primary key (user_id, course)
);

create table course_progress (
    user_id bigint      not null references app_user (id) on delete cascade,
    course  varchar(32) not null,
    chapter smallint    not null,
    done_at timestamptz not null default now(),
    primary key (user_id, course, chapter),
    foreign key (course, chapter) references course_chapter (course, number) on delete cascade
);

insert into feature_flag (key, audience, note) values ('course', 'STAFF', 'Staff preview; the owner launches it');
