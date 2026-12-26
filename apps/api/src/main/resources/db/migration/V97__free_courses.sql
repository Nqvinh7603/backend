-- V97: courses that are free for members (owner decision 26/12/2026: the Git course). A course without a plan is not sold:
-- chapter 1 is open to everyone, the other chapters open to anyone signed in. Paid courses keep every rule of V90.
-- Expand-only: an older image never lists this course, and its price list does not know it.
alter table course alter column plan_code drop not null;

insert into course (slug, title, plan_code, list_price_vnd, planned_chapters)
values ('git', 'Git và GitHub khi làm cùng AI agent', null, 0, 10)
on conflict (slug) do nothing;

-- Two courses: the menu entry opens the list. Left alone if an admin already pointed it elsewhere.
update menu_item set path = '/courses/' where key = 'course' and path = '/courses/ewallet/';
