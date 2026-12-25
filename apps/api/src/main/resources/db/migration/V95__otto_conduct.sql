-- V95: swearing at Otto (owner's rule, 25/12/2026; Terms, "Fair use"). The first time the member gets a warning in the chat
-- and by mail, the second time the account is disabled. One row per counted offence, kept with the account as the reason
-- for the warning or the lock (otto_message is purged after 30 days). Nothing from before this rule is counted.
create table otto_strike (
    id         bigserial primary key,
    user_id    bigint      not null references app_user (id) on delete cascade,
    question   text        not null constraint otto_strike_question_size check (length(question) <= 500),
    created_at timestamptz not null
);

create index otto_strike_user_ix on otto_strike (user_id, created_at);

-- A swearing message from before the rule: when an admin sent its author the reminder of the rule (at most once, not a
-- counted offence).
alter table otto_message add column reminded_at timestamptz;
