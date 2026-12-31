-- V106 (owner decision 31/12/2026): the second paid course, and plain technology names for all of them.
-- The course is listed, readable and for sale only once it has a published chapter (CourseRepository.published), so this
-- file alone shows nothing to members. Same rules as the e-wallet course: bought once, open in every paid Max plan.
-- COURSE_COMPANY: a plan code has at most 16 characters.
-- available_from only hides the plan from images older than V90, as there.
insert into pro_plan (code, name_vi, name_en, price_vnd, months, sort_order, course, available_from) values
    ('COURSE_COMPANY', 'Khoá học làm dự án công ty với Spring Boot',
     'Course: Spring Boot on a company project (in Vietnamese)', 99000, 1, 41, 'enterprise',
     timestamptz '9999-01-01 00:00:00+00')
on conflict (code) do nothing;

insert into course (slug, title, plan_code, list_price_vnd, included_plans, planned_chapters)
values ('enterprise', 'Làm dự án công ty với Spring Boot', 'COURSE_COMPANY', 149000, '{MAX_1M,MAX_3M,MAX_12M}', 9)
on conflict (slug) do nothing;

-- The names on the course pages (features/course/catalog) and on orders, receipts and mails now match.
update course set title = 'Làm ví điện tử với Spring Boot, PostgreSQL và AWS' where slug = 'ewallet';
update course set title = 'Git và GitHub khi đi làm' where slug = 'git';
update course set title = 'Review code Spring Boot' where slug = 'review';

update pro_plan
set name_vi = 'Khoá học làm ví điện tử với Spring Boot, PostgreSQL và AWS',
    name_en = 'Course: build an e-wallet with Spring Boot and AWS (in Vietnamese)',
    updated_at = now()
where code = 'COURSE_EWALLET';
