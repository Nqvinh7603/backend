-- Một dòng cho mỗi Idempotency-Key: PRIMARY KEY là thứ chặn hai request cùng key cùng chuyển tiền.
create table idempotency_record (
    idem_key      text primary key,
    request_hash  text        not null,
    http_status   int,
    response_body text,
    created_at    timestamptz not null default now()
);
