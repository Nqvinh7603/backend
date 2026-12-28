-- V102: the first menu entry is called Lộ trình again (the owner, 28/12/2026: "Học" says nothing), and Khoá học is back in the
-- main menu after Phỏng vấn. A label an admin has changed since V101 is left alone, and so is a course row already shown again
-- from /admin/access.
update menu_item
set label_vi   = 'Lộ trình',
    label_en   = 'Roadmap',
    updated_at = now()
where key = 'roadmap'
  and label_vi = 'Học'
  and path = '/roadmap/';

update menu_item
set visible    = true,
    sort_order = 35,
    updated_at = now()
where key = 'course'
  and group_key = 'main'
  and not visible;
