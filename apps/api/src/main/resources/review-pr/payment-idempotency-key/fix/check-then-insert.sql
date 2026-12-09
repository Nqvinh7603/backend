CREATE TABLE idempotency_record (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT      NOT NULL,
    idempotency_key VARCHAR(64) NOT NULL,
    request_hash    CHAR(64)    NOT NULL,
    status          VARCHAR(16) NOT NULL,          -- IN_PROGRESS | COMPLETED
    response_body   TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- The database, not a prior SELECT, decides who owns the key.
    CONSTRAINT uq_idempotency_user_key UNIQUE (user_id, idempotency_key)
);

-- Claim the key before charging (short transaction, committed at once):
-- INSERT INTO idempotency_record (user_id, idempotency_key, request_hash, status)
-- VALUES (:userId, :key, :hash, 'IN_PROGRESS')
-- ON CONFLICT (user_id, idempotency_key) DO NOTHING;
-- 0 rows inserted: load the row; COMPLETED + same hash -> replay, IN_PROGRESS -> 409, other hash -> 422.
