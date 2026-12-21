-- Max-only interview questions (21/12/2026). Expand-only: the checks below only accept one more value, nothing an older
-- API image writes becomes invalid, so blue-green deploys can run both images side by side.

-- A fourth access level next to free / pro / pro_only: max = Pro Max members only (plus members whose paid Pro was bought
-- before 22/12/2026, see MaxQuestions in the pro module); no trial and no ordinary Pro unlocks it.
alter table content_item drop constraint content_item_fm_access_check;
alter table content_item add constraint content_item_fm_access_check
    check (fm_access in ('free', 'pro', 'pro_only', 'max'));
alter table content_status drop constraint content_status_access_check;
alter table content_status add constraint content_status_access_check
    check (access in ('free', 'pro', 'pro_only', 'max'));
