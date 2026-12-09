# Look up the key, then insert, with no unique constraint

The flow is "find the key, if missing charge, save the key at the end". The client times out after 5 seconds and retries while the first request still waits on the provider (6 seconds): the second request finds no key, because the first record is not written yet, and charges again. The customer pays twice, the exact bug this PR fixes. The index on `idempotency_key` is not unique, so both records insert fine. The test sends its two requests sequentially and never sees this.

Fix: add `UNIQUE (user_id, idempotency_key)` and claim the key before charging: insert an `IN_PROGRESS` record in a short, committed transaction. A duplicate hits the unique violation and gets 409, or the stored response once the record is `COMPLETED`.
