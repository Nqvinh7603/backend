-- Free "Java backend level test" (09/12/2026, lead magnet): 15 quiz questions, no sign-up, graded here.
-- The web app pushes the right option of each question's quiz with the catalog; the quiz text stays in Markdown.
alter table content_item add column quiz_answer smallint
    constraint content_item_quiz_answer_check check (quiz_answer between 0 and 3);

-- One attempt per start. Guests are known only by the opaque token in their httpOnly cookie (only its SHA-256 is
-- stored) and a keyed hash of their address for the per-IP rate limit: no email, no raw IP. user_id is set when a
-- signed-in member starts, or when a guest signs up / in and claims the attempt. public_id is the share URL id.
create table level_test_attempt (
    id          bigint generated always as identity primary key,
    public_id   varchar(16) not null constraint level_test_attempt_public_id_key unique,
    token_hash  varchar(64) not null constraint level_test_attempt_token_key unique,
    user_id     bigint references app_user (id) on delete cascade,
    lang        varchar(2)  not null constraint level_test_attempt_lang_check check (lang in ('vi', 'en')),
    ip_hash     varchar(32) not null,
    total       smallint    not null,
    started_at  timestamptz not null,
    finished_at timestamptz,
    seconds     integer,
    correct     smallint,
    score       smallint constraint level_test_attempt_score_check check (score between 0 and 100),
    level       varchar(8) constraint level_test_attempt_level_check check (level in ('junior', 'middle', 'senior')),
    claimed_at  timestamptz,
    shared_at   timestamptz
);

-- Per-IP rate limit (attempts of one address in the last hour), a member's attempts newest first (keyset by id), and
-- the purge of unclaimed guest attempts (oldest first).
create index level_test_attempt_ip_ix on level_test_attempt (ip_hash, started_at desc);
create index level_test_attempt_user_ix on level_test_attempt (user_id, id desc) where user_id is not null;
create index level_test_attempt_guest_ix on level_test_attempt (started_at, id) where user_id is null;

-- The drawn questions in order. answer is the right option at draw time (never sent to the browser before grading);
-- pick is the chosen option (null = skipped), correct is set when the attempt is finished.
create table level_test_item (
    attempt_id bigint      not null references level_test_attempt (id) on delete cascade,
    position   smallint    not null,
    slug       varchar(200) not null,
    topic      varchar(64) not null,
    area       varchar(16) not null,
    level      varchar(8)  not null constraint level_test_item_level_check check (level in ('junior', 'mid', 'senior')),
    answer     smallint    not null constraint level_test_item_answer_check check (answer between 0 and 3),
    pick       smallint constraint level_test_item_pick_check check (pick between 0 and 3),
    correct    boolean,
    primary key (attempt_id, position)
);
