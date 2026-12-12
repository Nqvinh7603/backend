-- Level test question bank in admin (12/12/2026): the owner turns a round-1 question or a round-2 coding problem off (or
-- back on) with a note. No row = enabled. The exam builder never draws a disabled one; every change is audited
-- (level_test.question.toggle / level_test.problem.toggle). kind: question (interview question slug) | problem (exercise slug).
create table level_test_override (
    kind       varchar(8)   not null constraint level_test_override_kind_check check (kind in ('question', 'problem')),
    slug       varchar(200) not null,
    enabled    boolean      not null,
    note       varchar(500),
    updated_by bigint references app_user (id) on delete set null,
    updated_at timestamptz  not null,
    primary key (kind, slug)
);

-- Per-question stats and the recent attempts of one question in the bank tab.
create index level_test_item_slug_ix on level_test_item (slug);
