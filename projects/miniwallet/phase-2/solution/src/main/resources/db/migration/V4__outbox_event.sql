create table outbox_event (
    id           bigint generated always as identity primary key,
    aggregate_id bigint      not null,
    event_type   text        not null,
    payload      text        not null,
    created_at   timestamptz not null default now(),
    published_at timestamptz
);

-- Relay chỉ quét các dòng chưa gửi.
create index outbox_event_unpublished_idx on outbox_event (id) where published_at is null;
