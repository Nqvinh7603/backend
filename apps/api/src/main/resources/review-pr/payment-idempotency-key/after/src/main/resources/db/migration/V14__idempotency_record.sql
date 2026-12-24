CREATE TABLE idempotency_record (
    id              BIGSERIAL PRIMARY KEY,
    idempotency_key VARCHAR(64) NOT NULL,
    response_body   TEXT        NOT NULL, ##ok-4
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_idempotency_record_key ON idempotency_record (idempotency_key); ##check-then-insert
