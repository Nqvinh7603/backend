-- Hai service, hai schema: payment không đọc bảng của notification và ngược lại; chỉ nói chuyện qua Kafka.
create table payment.topup (
    id         bigint generated always as identity primary key,
    txn_ref    text           not null unique,
    account_id bigint         not null,
    amount     numeric(19, 2) not null check (amount > 0),
    status     text           not null,
    created_at timestamptz    not null default now(),
    updated_at timestamptz    not null default now()
);

create table notification.processed_event (
    event_id     text primary key,
    processed_at timestamptz not null default now()
);

create table notification.notification (
    id         bigint generated always as identity primary key,
    event_id   text        not null,
    account_id bigint      not null,
    message    text        not null,
    created_at timestamptz not null default now()
);
