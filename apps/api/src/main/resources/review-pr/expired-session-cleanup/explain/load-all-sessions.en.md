# Loads every session into memory to delete a few

`findAll()` reads the whole `user_session` table, valid sessions included, and the filter runs in Java. With 30-day sessions and 1.5 million rows, every 10 minutes the job pulls 1.5 million rows over the network and builds 1.5 million entities: hundreds of megabytes of heap, long GC pauses, and an OutOfMemoryError once the table grows. `deleteAll(expired)` then handles them one by one: a `SELECT` by id and a `DELETE` for each row, so 50,000 expired sessions mean 100,000 statements.

Fix: let the database do it in one statement: a `@Modifying @Query("delete from UserSession s where s.expiresAt < :now")` called inside a `@Transactional` method, backed by an index on `expires_at`. For a huge backlog, delete in batches of a few thousand rows per run.
