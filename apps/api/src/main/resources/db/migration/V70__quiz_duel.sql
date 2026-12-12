-- V70 (V68 skipped: it would sort before V69 ask_otto, already applied; Flyway runs in order). "Đấu nhanh 1v1": quiz duel.
-- Live rooms live in Redis (or in memory without Redis); only finished duels land here.

create table quiz_duel (
    id          bigserial primary key,
    code        varchar(12) not null unique,
    topic       varchar(64),
    level       varchar(8)  constraint quiz_duel_level_check check (level in ('junior', 'mid', 'senior')),
    host_id     bigint references app_user (id) on delete set null,
    guest_id    bigint references app_user (id) on delete set null,
    host_score  int         not null,
    guest_score int         not null,
    -- 0 = host, 1 = guest, null = draw
    winner_seat smallint    constraint quiz_duel_winner_check check (winner_seat in (0, 1)),
    reason      varchar(10) not null constraint quiz_duel_reason_check check (reason in ('COMPLETED', 'FORFEIT')),
    questions   smallint    not null,
    started_at  timestamptz not null,
    finished_at timestamptz not null
);

create index quiz_duel_host_ix on quiz_duel (host_id, finished_at desc);
create index quiz_duel_guest_ix on quiz_duel (guest_id, finished_at desc);
create index quiz_duel_finished_ix on quiz_duel (finished_at);

-- One row per question and seat. pick: original option index (0-3), null = no answer in time.
create table quiz_duel_answer (
    duel_id  bigint       not null references quiz_duel (id) on delete cascade,
    position smallint     not null,
    seat     smallint     not null constraint quiz_duel_answer_seat_check check (seat in (0, 1)),
    slug     varchar(200) not null,
    pick     smallint     constraint quiz_duel_answer_pick_check check (pick between 0 and 3),
    correct  boolean      not null,
    millis   int,
    points   int          not null,
    primary key (duel_id, position, seat)
);

insert into feature_flag (key, audience, note) values ('quiz_duel', 'OWNER', 'Owner tests first');
