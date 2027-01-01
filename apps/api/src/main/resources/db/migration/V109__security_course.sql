-- V109 (owner decision 01/01/2027): the fourth paid course, Spring Security.
-- Same rules as V106 and V108: listed, readable and for sale only once it has a published chapter.
insert into pro_plan (code, name_vi, name_en, price_vnd, months, sort_order, course, available_from) values
    ('COURSE_SECURITY', 'Khoá học Spring Security thực chiến',
     'Course: Spring Security in practice (in Vietnamese)', 99000, 1, 43, 'security',
     timestamptz '9999-01-01 00:00:00+00')
on conflict (code) do nothing;

insert into course (slug, title, plan_code, list_price_vnd, included_plans, planned_chapters)
values ('security', 'Spring Security thực chiến', 'COURSE_SECURITY', 149000, '{MAX_1M,MAX_3M,MAX_12M}', 10)
on conflict (slug) do nothing;
