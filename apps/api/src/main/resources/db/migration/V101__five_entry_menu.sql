-- V101: the sidebar follows the learning order (27/12/2026, approved by the owner): Học, Luyện tập, Phỏng vấn, Thư viện, Gói Pro.
-- Courses, notebooks and resources are linked from Thư viện, the level test from Phỏng vấn. Those rows are hidden, not deleted:
-- their pages keep their URLs and /admin/access can show them again. Mentor 1:1 was dropped on 26/12/2026.
--
-- A row whose label or path an admin has changed since is left alone. Order, badge and visibility are set on purpose: the
-- admin's own order was made for the longer menu.
update menu_item m
set label_vi   = s.new_label_vi,
    label_en   = s.new_label_en,
    sort_order = s.new_sort_order,
    updated_at = now()
from (values
        ('roadmap', 'Lộ trình', '/roadmap/', 'Học', 'Learn', 10),
        ('exercises', 'Luyện tập', '/practice/', 'Luyện tập', 'Practice', 20),
        ('interview', 'Phỏng vấn', '/interview/', 'Phỏng vấn', 'Interview', 30),
        ('posts', 'Bài viết', '/posts/', 'Thư viện', 'Library', 40),
        ('pro', 'Gói Pro', '/pro/', 'Gói Pro', 'Pro plans', 50)
     ) as s (key, label_vi, path, new_label_vi, new_label_en, new_sort_order)
where m.key = s.key
  and m.label_vi = s.label_vi
  and m.path = s.path;

update menu_item
set visible    = false,
    sort_order = sort_order + 100,
    updated_at = now()
where group_key = 'main'
  and key in ('course', 'notebook', 'level-test', 'resources', 'mentor');
