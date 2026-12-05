-- Personal Trello-style boards (05/12/2026). Every board belongs to one member and nobody else can read it; the API
-- checks board.user_id on every call. Order inside a parent is a fractional rank (double precision): moving one row
-- writes one row (the midpoint of its new neighbours); the app renumbers a parent when two ranks get too close.
-- Caps (20 boards/member, 30 lists and 1000 cards/board, 50 labels/board, 10 checklists and 50 items/card,
-- 200 comments/card) are enforced by the app under a row lock on the board; activity keeps the last 200 rows/card.
create table board (
    id             bigserial        primary key,
    user_id        bigint           not null references app_user (id) on delete cascade,
    title          varchar(100)     not null,
    color          varchar(20)      not null default 'blue',
    position       double precision not null,
    starred        boolean          not null default false,
    archived       boolean          not null default false,
    last_opened_at timestamptz,
    created_at     timestamptz      not null default now(),
    updated_at     timestamptz      not null default now()
);

-- "My boards" (all, ordered) and the per-member cap read the same rows.
create index board_user_position_idx on board (user_id, position);

create table board_list (
    id         bigserial        primary key,
    board_id   bigint           not null references board (id) on delete cascade,
    title      varchar(100)     not null,
    position   double precision not null,
    archived   boolean          not null default false,
    created_at timestamptz      not null default now()
);

create index board_list_board_position_idx on board_list (board_id, position);

create table card (
    id          bigserial        primary key,
    board_id    bigint           not null references board (id) on delete cascade,
    list_id     bigint           not null references board_list (id) on delete cascade,
    title       varchar(200)     not null,
    description text             not null default '' constraint card_description_length check (length(description) <= 10000),
    cover       varchar(20),
    start_date  date,
    due_date    date,
    done        boolean          not null default false,
    position    double precision not null,
    archived    boolean          not null default false,
    created_at  timestamptz      not null default now(),
    updated_at  timestamptz      not null default now()
);

create index card_list_position_idx on card (list_id, position);
-- Board load, the 1000-card cap and "search my cards" (joined through board.user_id) go by board.
create index card_board_idx on card (board_id, updated_at desc);

create table card_label (
    id       bigserial   primary key,
    board_id bigint      not null references board (id) on delete cascade,
    name     varchar(40) not null default '',
    color    varchar(20) not null
);

create index card_label_board_idx on card_label (board_id);

create table card_label_link (
    card_id  bigint not null references card (id) on delete cascade,
    label_id bigint not null references card_label (id) on delete cascade,
    primary key (card_id, label_id)
);

create index card_label_link_label_idx on card_label_link (label_id);

create table checklist (
    id        bigserial        primary key,
    card_id   bigint           not null references card (id) on delete cascade,
    title     varchar(100)     not null,
    position  double precision not null,
    hide_done boolean          not null default false
);

create index checklist_card_position_idx on checklist (card_id, position);

-- card_id is copied from the checklist so the board load counts done/total per card without a join, and the
-- 50-items-per-card cap is one indexed count.
create table checklist_item (
    id           bigserial        primary key,
    checklist_id bigint           not null references checklist (id) on delete cascade,
    card_id      bigint           not null references card (id) on delete cascade,
    text         varchar(300)     not null,
    done         boolean          not null default false,
    position     double precision not null
);

create index checklist_item_list_position_idx on checklist_item (checklist_id, position);
create index checklist_item_card_idx on checklist_item (card_id);

-- Personal notes on a card (the board is private, so "comments" are the owner's own timestamped notes).
create table card_comment (
    id         bigserial     primary key,
    card_id    bigint        not null references card (id) on delete cascade,
    body       varchar(5000) not null,
    created_at timestamptz   not null default now(),
    updated_at timestamptz   not null default now()
);

create index card_comment_card_idx on card_comment (card_id, id);

-- What happened to a card (created, moved A → B, due changed, checklist item done…); names are snapshotted in
-- payload so the feed still reads right after a list is renamed or deleted.
create table card_activity (
    id         bigserial   primary key,
    card_id    bigint      not null references card (id) on delete cascade,
    kind       varchar(30) not null,
    payload    jsonb       not null default '{}',
    created_at timestamptz not null default now()
);

create index card_activity_card_idx on card_activity (card_id, id);
