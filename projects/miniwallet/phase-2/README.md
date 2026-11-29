# Phase 2: Idempotency-Key, outbox, cache Redis, rate limit / Idempotency-Key, outbox, Redis cache, rate limit

```bash
cd starter && ./mvnw verify   # Docker (PostgreSQL, Redis) / Docker (PostgreSQL, Redis)
```

Xong khi lệnh trên báo BUILD SUCCESS. / Done when it prints BUILD SUCCESS.

| Test nghiệm thu / Acceptance test | Bài tập / Labs |
| --- | --- |
| `IdempotencyAcceptanceTest` | idempotency-trong-he-thong-phan-tan |
| `OutboxAcceptanceTest` | distributed-transaction-saga-2pc-outbox |
| `CacheAndRateLimitAcceptanceTest` | cache-aside-va-invalidation, su-co-cache-avalanche-breakdown-penetration, rate-limiting-thuat-toan-va-redis |

Cần viết / To write: `OutboxRelay`, migration `V3`/`V4`, `WalletController.transfer` (Idempotency-Key, rate limit), `balance` (cache).
