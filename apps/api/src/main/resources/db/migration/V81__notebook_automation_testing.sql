-- V81: a seventh notebook, "Automation Test với Java" (owner, 14/12/2026), priced like the DevOps notebook (29.000đ).
-- Same model as V52: a pro_plan row whose notebook column names what it sells. Expand-only (blue-green safe):
--   * available_from far in the future, so an older image (rollback) never lists or sells it; the new image ignores
--     available_from on notebook plans.
--   * The combos are no longer "6 notebooks": their names lose the count (only where an admin has not renamed them).
--   * Members who already own all six earlier notebooks (combo buyers, all-six grants) keep owning the whole set:
--     they get the new one as a MANUAL grant, so they are not offered the combo again for the missing book.

insert into pro_plan (code, name_vi, name_en, price_vnd, months, sort_order, notebook, available_from) values
    ('NB_AUTOMATION', 'Sổ tay Automation Test với Java', 'Automation Testing with Java notebook', 29000, 1, 28,
     'automation-testing', timestamptz '9999-01-01 00:00:00+00')
on conflict (code) do nothing;

update pro_plan set name_vi = 'Trọn bộ sổ tay', name_en = 'All notebooks', updated_at = now()
where code = 'NB_ALL' and name_vi = 'Trọn bộ 6 sổ tay';

update pro_plan set name_vi = 'Pro 3 tháng + trọn bộ sổ tay', name_en = 'Pro 3 months + all notebooks', updated_at = now()
where code = 'COMBO_3M_NB_ALL' and name_vi = 'Pro 3 tháng + trọn bộ 6 sổ tay';

insert into notebook_entitlement (user_id, notebook, source, note)
select user_id, 'automation-testing', 'MANUAL', 'V81: trọn bộ có thêm sổ tay Automation Test'
from notebook_entitlement
where notebook in ('java-core', 'java-concurrency', 'database', 'spring', 'system-design', 'docker-devops')
group by user_id
having count(distinct notebook) = 6
on conflict (user_id, notebook) do nothing;
