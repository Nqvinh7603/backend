// The key belongs to one user: store and look it up together with the user id.
Optional<IdempotencyRecord> previous =
        idempotencyRecordRepository.findByUserIdAndIdempotencyKey(userId, idempotencyKey);

idempotencyRecordRepository.save(new IdempotencyRecord(userId, idempotencyKey, requestHash, response));

// Migration: user_id BIGINT NOT NULL, UNIQUE (user_id, idempotency_key)
