-- Pro content (05/12/2026). Expand-only: every check below only accepts more values, nothing an older API image
-- writes becomes invalid, so blue-green deploys can run both images side by side.

-- A third access level next to free / pro: pro_only = Pro members only, the daily Pro trial never unlocks it.
-- Posts now have an access level too (missing = free for posts, pro for questions; see ContentRules.effectiveAccess).
alter table content_item drop constraint content_item_fm_access_check;
alter table content_item add constraint content_item_fm_access_check
    check (fm_access in ('free', 'pro', 'pro_only'));
alter table content_status drop constraint content_status_access_check;
alter table content_status add constraint content_status_access_check
    check (access in ('free', 'pro', 'pro_only'));

-- Pro trial: members without Pro read a few Pro posts in full per Vietnam day (app.pro.trial.posts-per-day).
alter table pro_trial_use drop constraint pro_trial_use_kind_check;
alter table pro_trial_use add constraint pro_trial_use_kind_check
    check (kind in ('ANSWER', 'CODE', 'MOCK', 'MOCK_ANSWER', 'POST'));
