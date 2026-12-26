-- "Vườn linh thú" in the "Của tôi" group, right after the prep plan (its plants are the cards under review).
-- Behind the pet_garden flag: only the owner sees it now, and it follows the flag when the garden opens.
insert into menu_item (key, group_key, label_vi, label_en, path, icon, sort_order, audience, required_flag)
select 'garden', 'mine', 'Vườn linh thú', 'Pet garden', '/me/garden/', 'paw-print',
       coalesce((select sort_order + 2 from menu_item where key = 'plan' and group_key = 'mine'),
                (select coalesce(max(sort_order), 0) + 10 from menu_item where group_key = 'mine')),
       'MEMBER', 'pet_garden'
on conflict (key) do nothing;
