-- V92: Mentor 1:1 (23/12/2026). The form on /mentor/ sends its requests through the feedback table as their own kind,
-- and the page gets the last place in the main menu.
alter table bug_report drop constraint bug_report_kind_check;
alter table bug_report add constraint bug_report_kind_check check (kind in ('FEEDBACK', 'BUG', 'MENTOR'));

-- After Gói Pro, or last when the admin already chose their own order. /admin/access can move it, hide it or drop the badge.
insert into menu_item (key, group_key, label_vi, label_en, path, icon, sort_order, badge)
select 'mentor', 'main', 'Mentor 1:1', 'Mentor 1:1', '/mentor/', 'users-round',
       case when exists (select 1 from menu_item where key = 'pro' and sort_order = 60) then 65
            else (select coalesce(max(sort_order), 0) + 10 from menu_item where group_key = 'main') end,
       'NEW'
on conflict (key) do nothing;
