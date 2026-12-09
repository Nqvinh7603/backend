**Request changes**: the idempotency only works for sequential requests; the case it exists for, a retry while the first request is still running, still charges twice.

**Blocking**
- `PaymentService.java:42` and `V14__idempotency_record.sql:8`: look up the key, save it only at the end, with a non-unique index; concurrent retries charge twice and store two records.

**Should fix**
- `PaymentService.java:31`, `IdempotencyRecordRepository.java:8`: the key is looked up globally, not per `user_id`; one user can get another user's payment response.
- `PaymentService.java:34`: a repeated key is replayed without comparing the body; the same key with a different amount gets the old 201.
- `PaymentService.java:29`: `@Transactional` holds a DB connection through the provider call; a slow provider drains the pool.

**What's good**
- The full response JSON is stored and replayed exactly as first sent, and the key column matches the header's 64-character limit.

**Tests to add**
- Two concurrent requests with the same key (`CountDownLatch`, gateway mock that takes 2 seconds): the gateway is called once, the second request gets 409 or the stored response.
- Same key, different amount: expect 422.
