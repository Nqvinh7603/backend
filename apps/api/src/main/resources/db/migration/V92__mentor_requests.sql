-- V92: Mentor 1:1 (23/12/2026). The form on /mentor/ sends its requests through the feedback table as their own kind,
-- and the page comes right after Gói Pro in the main menu, wherever the admin moved that entry (orders go by tens).
alter table bug_report drop constraint bug_report_kind_check;
alter table bug_report add constraint bug_report_kind_check check (kind in ('FEEDBACK', 'BUG', 'MENTOR'));

-- /admin/access can move it, hide it or drop the badge.
insert into menu_item (key, group_key, label_vi, label_en, path, icon, sort_order, badge)
select 'mentor', 'main', 'Mentor 1:1', 'Mentor 1:1', '/mentor/', 'users-round',
       coalesce((select sort_order + 5 from menu_item where key = 'pro' and group_key = 'main'),
                (select coalesce(max(sort_order), 0) + 10 from menu_item where group_key = 'main')),
       'NEW'
on conflict (key) do nothing;
