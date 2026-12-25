-- V93: the course in the main menu (owner approved 25/12/2026, on sale from 27/12). It comes right after Luyện tập, wherever
-- the admin moved that entry. required_flag = course: the entry shows to the same people who can open /courses/, so it
-- appears by itself when the flag opens to everyone.
insert into menu_item (key, group_key, label_vi, label_en, path, icon, sort_order, badge, required_flag)
select 'course', 'main', 'Khoá học', 'Course', '/courses/ewallet/', 'wallet',
       coalesce((select sort_order + 5 from menu_item where key = 'exercises' and group_key = 'main'),
                (select coalesce(max(sort_order), 0) + 10 from menu_item where group_key = 'main')),
       'NEW', 'course'
on conflict (key) do nothing;
