# The relay loads every pending row in one go

`findByStatusOrderByIdAsc` has no limit. Usually a handful of rows are pending, but after Kafka is unreachable for 30 minutes at 300 events/s, 540,000 rows are waiting. The next run loads all of them as managed entities in one transaction, pushes 540,000 records into the producer (`send()` blocks once `buffer.memory`, 32 MB by default, is full) and flushes 540,000 updates at commit. That is minutes in one transaction and a big heap spike, and a failure near the end rolls back the whole batch, which is then sent again.

Fix: fetch a bounded batch per run, for example `findTop500ByStatusOrderByIdAsc` or a `Limit` parameter, commit per batch and loop while full batches come back. Add an index on `(status, id)`, or a partial index `WHERE status = 'PENDING'`, so the query stays cheap as `SENT` rows accumulate.
