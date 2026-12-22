-- V88: a shorter sidebar (22/12/2026). Six main entries for guests and members: Lộ trình, Phỏng vấn, Bài viết,
-- Luyện tập, Kiểm tra trình độ, Gói Pro. The other entries are hidden, not deleted: their pages keep their URLs, are
-- linked from inside those six (or the footer / account menu), and /admin/access can show them again.
--
-- Only rows that still hold every value of the V56 / V59 seed change. A row an admin edited (order, badge, audience,
-- visibility, flag, permission) stays exactly as the admin left it.
with seed (key, label_vi, label_en, path, icon, sort_order, required_flag,
           new_label_vi, new_label_en, new_path, new_sort_order, new_visible) as (
    values
        ('roadmap', 'Lộ trình', 'Roadmap', '/roadmap/', 'map', 20, null,
            'Lộ trình', 'Roadmap', '/roadmap/', 10, true),
        ('interview', 'Phỏng vấn', 'Interview', '/interview/', 'messages-square', 40, null,
            'Phỏng vấn', 'Interview', '/interview/', 20, true),
        ('posts', 'Bài viết', 'Posts', '/posts/', 'library-big', 30, null,
            'Bài viết', 'Posts', '/posts/', 30, true),
        ('exercises', 'Bài tập', 'Exercises', '/project/', 'code', 80, null,
            'Luyện tập', 'Practice', '/practice/', 40, true),
        ('level-test', 'Kiểm tra trình độ', 'Level test', '/level-test/', 'gauge', 60, 'level_test',
            'Kiểm tra trình độ', 'Level test', '/level-test/', 50, true),
        ('today', 'Hôm nay', 'Today', '/', 'sun', 10, null,
            'Hôm nay', 'Today', '/', 70, false),
        ('notebook', 'Sổ tay', 'Notebook', '/notebooks/', 'notebook-pen', 50, 'notebook',
            'Sổ tay', 'Notebook', '/notebooks/', 80, false),
        ('simulations', 'Mô phỏng', 'Simulations', '/architecture/', 'network', 70, null,
            'Mô phỏng', 'Simulations', '/architecture/', 90, false),
        ('resources', 'Kho tài nguyên', 'Resources', '/resources/', 'book-marked', 100, null,
            'Kho tài nguyên', 'Resources', '/resources/', 100, false),
        ('vocab', 'Từ vựng', 'Vocabulary', '/vocab/', 'languages', 110, null,
            'Từ vựng', 'Vocabulary', '/vocab/', 110, false),
        ('invite', 'Mời bạn bè', 'Invite friends', '/me/invite/', 'gift', 50, null,
            'Mời bạn bè', 'Invite friends', '/me/invite/', 50, false),
        ('contributions', 'Đóng góp', 'Contributions', '/me/contributions/', 'hand-heart', 60, null,
            'Đóng góp', 'Contributions', '/me/contributions/', 60, false),
        ('leaderboard', 'Bảng xếp hạng', 'Leaderboard', '/leaderboard/', 'trophy', 70, null,
            'Bảng xếp hạng', 'Leaderboard', '/leaderboard/', 70, false)
)
update menu_item m
set label_vi   = s.new_label_vi,
    label_en   = s.new_label_en,
    path       = s.new_path,
    sort_order = s.new_sort_order,
    visible    = s.new_visible,
    updated_at = now()
from seed s
where m.key = s.key
  and m.label_vi = s.label_vi
  and m.label_en = s.label_en
  and m.path = s.path
  and m.icon = s.icon
  and m.sort_order = s.sort_order
  and m.required_flag is not distinct from s.required_flag
  and m.visible
  and m.badge is null
  and m.audience = 'EVERYONE'
  and m.required_permission is null;

-- Gói Pro: after the level test, or last when the admin already chose their own order.
insert into menu_item (key, group_key, label_vi, label_en, path, icon, sort_order)
select 'pro', 'main', 'Gói Pro', 'Pro plans', '/pro/', 'crown',
       case when exists (select 1 from menu_item where key = 'level-test' and sort_order = 50) then 60
            else (select coalesce(max(sort_order), 0) + 10 from menu_item where group_key = 'main') end
on conflict (key) do nothing;
