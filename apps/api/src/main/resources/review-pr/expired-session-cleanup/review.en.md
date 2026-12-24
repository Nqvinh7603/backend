**Request changes.** The job reads the entire session table into memory every 10 minutes, which gets heavier exactly as the table it is meant to shrink grows.

**Blocking**
- `SessionCleanupJob.java:26` calls `findAll()` and filters in Java; 1.5 million sessions means 1.5 million entities on the heap per run, then `:33` deletes them one row at a time.

**Should fix**
- `SessionCleanupJob.java:25` turns local wall-clock time into an instant as if it were UTC; on a UTC+7 server the cutoff is 7 hours in the future and valid sessions get deleted.

**What's good**
- The cron lives in `application.yml`, so each environment can tune it without a build, and the job logs how many rows it removed.
- When nothing expired the job stops early and logs at `debug`, so the `info` log stays readable.

**Tests to add**
- A `@DataJpaTest` with expired and valid sessions, run under `TZ=Asia/Ho_Chi_Minh` with a fixed `Clock`: a session expiring in 1 hour must survive.
- A test asserting the cleanup issues a single `DELETE` (statement count via Hibernate statistics), not one per row.
