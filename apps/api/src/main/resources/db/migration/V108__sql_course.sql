-- V108 (owner decision 01/01/2027): the third paid course, for students of any language, not only Java.
-- Same rules as V106: listed, readable and for sale only once it has a published chapter, so this file alone shows nothing to members.
insert into pro_plan (code, name_vi, name_en, price_vnd, months, sort_order, course, available_from) values
    ('COURSE_SQL', 'Khoá học SQL thực chiến với PostgreSQL',
     'Course: SQL in practice with PostgreSQL (in Vietnamese)', 99000, 1, 42, 'sql',
     timestamptz '9999-01-01 00:00:00+00')
on conflict (code) do nothing;

insert into course (slug, title, plan_code, list_price_vnd, included_plans, planned_chapters)
values ('sql', 'SQL thực chiến với PostgreSQL', 'COURSE_SQL', 149000, '{MAX_1M,MAX_3M,MAX_12M}', 12)
on conflict (slug) do nothing;
