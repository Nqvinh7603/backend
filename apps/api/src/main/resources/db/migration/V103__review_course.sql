-- V103: the free course on reviewing AI-written Spring Boot code (owner decision 29/12/2026). Same rules as the Git course (V97).
insert into course (slug, title, plan_code, list_price_vnd, planned_chapters)
values ('review', 'Review code do AI viết', null, 0, 6)
on conflict (slug) do nothing;
