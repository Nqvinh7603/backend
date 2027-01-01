-- V110 (owner decision 01/01/2027): the fifth paid course, Kafka and Redis.
-- Same rules as V106, V108 and V109: listed, readable and for sale only once it has a published chapter.
insert into pro_plan (code, name_vi, name_en, price_vnd, months, sort_order, course, available_from) values
    ('COURSE_KAFKA', 'Khoá học Kafka và Redis thực chiến',
     'Course: Kafka and Redis in practice (in Vietnamese)', 99000, 1, 44, 'kafka-redis',
     timestamptz '9999-01-01 00:00:00+00')
on conflict (code) do nothing;

insert into course (slug, title, plan_code, list_price_vnd, included_plans, planned_chapters)
values ('kafka-redis', 'Kafka và Redis thực chiến', 'COURSE_KAFKA', 149000, '{MAX_1M,MAX_3M,MAX_12M}', 12)
on conflict (slug) do nothing;
