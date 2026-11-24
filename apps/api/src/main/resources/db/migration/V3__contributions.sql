create table contribution (
    id          uuid primary key,
    author_id   bigint       not null references app_user (id) on delete cascade,
    type        varchar(16)  not null constraint contribution_type_check check (type in ('FEEDBACK', 'QUESTION')),
    post_slug   varchar(200),
    locale      varchar(2)   not null constraint contribution_locale_check check (locale in ('vi', 'en')),
    title       varchar(200) not null,
    body        text         not null constraint contribution_body_length check (char_length(body) <= 8000),
    level       varchar(8)   constraint contribution_level_check check (level in ('junior', 'mid', 'senior')),
    answer      text         constraint contribution_answer_length check (char_length(answer) <= 8000),
    status      varchar(16)  not null default 'PENDING'
        constraint contribution_status_check check (status in ('PENDING', 'ACCEPTED', 'REJECTED')),
    reviewer_id bigint references app_user (id) on delete set null,
    review_note varchar(2000),
    created_at  timestamptz  not null default now(),
    reviewed_at timestamptz,
    constraint contribution_question_only_fields check (type = 'QUESTION' or (level is null and answer is null))
);

create index contribution_author_created_ix on contribution (author_id, created_at desc);
create index contribution_status_created_ix on contribution (status, created_at desc);
create index contribution_public_questions_ix on contribution (post_slug, locale, reviewed_at desc)
    where status = 'ACCEPTED' and type = 'QUESTION';
