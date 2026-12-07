-- "Review an AI-written PR" (07/12/2026): one row per graded submission. The exercises themselves live in the API jar
-- (classpath:review-pr/), so slug is plain text; progress (attempts, best score) is aggregated from these rows.
create table review_pr_attempt (
    id              bigint generated always as identity primary key,
    user_id         bigint      not null references app_user (id) on delete cascade,
    slug            text        not null,
    score           smallint    not null check (score between 0 and 100),
    found           smallint    not null,
    partial         smallint    not null,
    missed          smallint    not null,
    false_positives smallint    not null,
    created_at      timestamptz not null default now()
);

-- Progress of one member: all their attempts, per exercise (list page and the result of a submit).
create index review_pr_attempt_user_slug on review_pr_attempt (user_id, slug, score desc);
