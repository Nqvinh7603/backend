-- V69 (V67: AI interview; V68 is taken by the quiz-duel PR). "Hỏi Otto": a short chat in Otto's panel that answers
-- backend / Java interview questions from SteelReed's own reference answers only (Claude Haiku 5.5). Owner-only at first.

-- Chat calls share the AI call log, the budgets and the kill switch with grading (kind CHAT). Grading's quota counts
-- ANSWER / FOLLOW only; the chat quota counts CHAT.
alter table ai_call drop constraint ai_call_kind_check;
alter table ai_call add constraint ai_call_kind_check check (kind in ('ANSWER', 'FOLLOW', 'CHAT'));
-- Today's chat cost (the chat sub-budget, so chat never starves grading).
create index ai_call_day_kind_ix on ai_call (local_day, kind);

-- Chat spacing (one message per few seconds) lives beside the grading spacing, on the same per-member lock row.
alter table ai_rate add column chat_last_at timestamptz not null default 'epoch';

-- Keyword retrieval over the reference answers (no vector DB): 'simple' keeps Vietnamese words as they are.
alter table content_reference add column tsv tsvector generated always as (to_tsvector('simple', body)) stored;
create index content_reference_tsv_ix on content_reference using gin (tsv);

-- Questions and answers kept 30 days for quality review (admins see them without any account detail), then purged.
-- user_id only so deleting an account deletes its rows; the API never sends it to Anthropic.
create table otto_message (
    id         bigserial primary key,
    user_id    bigint       references app_user (id) on delete cascade,
    lang       varchar(2)   not null constraint otto_message_lang_check check (lang in ('vi', 'en')),
    tier       varchar(8)   not null constraint otto_message_tier_check check (tier in ('FREE', 'PRO', 'MAX')),
    question   text         not null constraint otto_message_question_size check (length(question) <= 500),
    answer     text constraint otto_message_answer_size check (length(answer) <= 8000),
    sources    varchar(1000) not null default '',
    outcome    varchar(10)  not null
        constraint otto_message_outcome_check check (outcome in ('OK', 'NO_SOURCE', 'REFUSED', 'TRUNCATED', 'FAILED')),
    created_at timestamptz  not null default now()
);

create index otto_message_created_ix on otto_message (created_at desc);

insert into feature_flag (key, audience, note) values ('ask_otto', 'OWNER', 'Hỏi Otto chat (Claude Haiku 5.5); needs ANTHROPIC_API_KEY');
