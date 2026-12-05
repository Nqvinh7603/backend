-- History of one account in audit_log (owner's user detail: last impersonation start), newest first.
create index audit_log_target_action_at_ix on audit_log (target, action, at desc);
