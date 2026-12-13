-- V79: members can delete their own result card (13/12/2026). The row stays as a tombstone so /s/<id> can say "deleted"
-- instead of 404; deleting wipes what the card showed (payload becomes '{}', display_name null). The member can share the
-- same result again later, so the one-card-per-result rule only covers live cards.
alter table result_share add column deleted_at timestamptz;
drop index result_share_source_ux;
create unique index result_share_source_ux on result_share (user_id, kind, source_ref, show_name) where deleted_at is null;
