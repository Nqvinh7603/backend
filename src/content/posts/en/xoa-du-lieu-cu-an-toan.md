---
title: "Cleanup cron jobs: batched deletes, archiving and partitions"
description: "Why one DELETE of millions of rows hurts the database, deleting in batches with one transaction each, archiving before deleting, DROP PARTITION, observing the job, and a complete purge job in Spring."
date: 2026-11-17
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [batch-delete, soft-delete, data-archiving, partitioning, dead-mans-switch]
---

> **Cron jobs** series: [1. Cron expressions and @Scheduled](/en/posts/cron-job) · **2. Deleting old data safely**

[Part 1](/en/posts/cron-job) set up the problem: the system uses **soft deletes** (it flips `status` to `INACTIVE` instead of removing the row), so data nobody uses stays in the table forever; the table grows, indexes grow, and queries and backups slow down. The fix is a periodic cron job that **backs up and then hard deletes** rows that have been `INACTIVE` for more than X months.

Scheduling it is the easy part (cron expressions, `@Scheduled`, ShedLock and idempotency are all in [part 1](/en/posts/cron-job)). The hard part is **deleting safely** on a production database that is serving users. This part covers why you don't delete everything at once, deleting in batches, backing up first, partitioning, knowing whether the job is still alive, and the complete exercise.

## 1. Deleting old data safely

### Don't delete it all in one go

```sql
-- Dangerous on a large table
DELETE FROM orders WHERE status = 'INACTIVE' AND updated_at < now() - interval '6 months';
```

:::pitfall[One `DELETE` of millions of rows hurts the whole database]{level=mid}
A single `DELETE` that removes millions of rows (e.g. purging old `INACTIVE` rows in one go) will:

- Hold one **very long transaction**: locking those rows and blocking anything else that touches them.
- Generate a huge amount of **WAL/binlog**, causing **replication lag** on replicas and possibly filling the disk.
- In PostgreSQL, leave millions of dead tuples for `VACUUM`; in MySQL InnoDB, bloat the undo log.
- Roll back everything if it fails halfway, wasting all that time.

The fix: delete in small batches, each in its own short transaction.
:::

### Delete in batches, one transaction per batch

```mermaid
flowchart TD
  S[Job starts, acquires the lock] --> Q[Fetch up to N matching ids]
  Q --> E{Any rows left?}
  E -- no --> D[Log, emit metrics, release the lock]
  E -- yes --> A[Copy them to the archive table]
  A --> X[Delete those N rows]
  X --> C[Commit the batch transaction]
  C --> P[Short pause to let the DB breathe]
  P --> Q
```

PostgreSQL: archive and delete in **a single statement** (one transaction) with a data-modifying CTE:

```sql
WITH batch AS (
    SELECT id
    FROM products
    WHERE status = 'INACTIVE' AND updated_at < :cutoff
    ORDER BY id
    LIMIT :batchSize
    FOR UPDATE SKIP LOCKED
),
archived AS (
    INSERT INTO products_archive              -- same columns as products + archived_at at the end
    SELECT p.*, now()
    FROM products p
    JOIN batch b ON b.id = p.id
    RETURNING id
)
DELETE FROM products p
USING archived a
WHERE p.id = a.id;
```

MySQL supports `DELETE ... ORDER BY id LIMIT 1000` directly on a single table, so you can do `INSERT INTO ... SELECT ... LIMIT` and then `DELETE` the same IDs in one transaction.

Things to think about:

- **An index** for the filter, e.g. `(status, updated_at)` or a partial index `WHERE status = 'INACTIVE'`. Without one, every batch is a full scan.
- **Batch size**: 500-5000 rows depending on row width; measure each batch and keep it under a few seconds.
- **Foreign keys**: delete children first (`order_items` before `orders`), or only delete a parent when all its children qualify too. Be careful with `ON DELETE CASCADE` on large tables: one parent row can drag tens of thousands of children into the same transaction.
- **Off-peak hours** and a **total time budget**: stop after X minutes and continue next time. Because you delete by condition, resuming anywhere is correct.

### Back up before you delete

:::tradeoff[Backing up before a hard delete: archive table, object storage or DB backups]{level=mid}
A hard delete **can't be undone**. Your options:

| Approach | Pros | Cons |
| --- | --- | --- |
| Archive table in the same DB (archive and delete in one transaction) | Atomic with the delete, easy to restore with SQL | Still uses space in the primary DB |
| Export to object storage (S3, GCS) as Parquet/CSV/JSON first, then delete | Cheap, off the primary DB | Not atomic: confirm the file is fully written and row counts match before deleting |
| Rely on DB backups/PITR | No code | Restoring a handful of rows from a full backup is painful |
:::

Remember that archives are data too: they need a **retention period** and must follow personal-data regulations. Personal data a user asked you to erase may have to be truly deleted rather than archived.

### The large-scale alternative: partitioning

:::tradeoff[Cleaning up old data: DROP PARTITION or batched deletes]{level=senior}
Batched deletes (one short transaction per batch) work on any table but still cost WAL, locks and dead tuples. If the table is partitioned by month (`PARTITION BY RANGE (created_at)`), cleaning up old data is just `DETACH`/`DROP PARTITION`: nearly instant, no dead tuples. Great for logs, events and history; less so for business data whose `INACTIVE` status isn't tied to when the row was created.
:::

Real numbers for this comparison are in the partitioning section of [How joins run and when to partition a table](/en/posts/join-algorithm-va-partition): on PostgreSQL, removing one month of data (about 65,000 rows) took 316 ms with `DELETE` and produced WAL and dead tuples, while `DETACH PARTITION` took 2 ms. That post also shows what partitioning costs: primary keys and unique constraints must include the partition key, and a query that doesn't filter on the partition key has to read every partition.

### Make it observable

- Log the start, the end, the number of rows archived/deleted and the duration.
- Metrics: `job_last_success_timestamp`, `rows_deleted_total`, duration.
- An alert for "the job hasn't succeeded in 25 hours" (a **dead man's switch**). A failing job at least leaves logs; a job that **never ran** leaves nothing at all.

## Exercises

### The task

The task (paraphrased): finish the pet project, and write a job that runs at **00:00:00 on June 1 every year** to delete `INACTIVE` records from the system's tables.

### Solution

The solution uses `@Scheduled`, ShedLock (`@SchedulerLock`) and an injected `Clock`, all explained in [part 1](/en/posts/cron-job).

The Spring cron expression: `0 0 0 1 6 *` (sec min hour day month weekday), with `zone = "Asia/Ho_Chi_Minh"`. I checked it: the next runs are 2026-06-01, 2027-06-01, 2028-06-01...

Configuration, so the schedule can change without a rebuild:

```yaml
jobs:
  purge-inactive:
    cron: "0 0 0 1 6 *"
    zone: "Asia/Ho_Chi_Minh"
    retention: P6M          # only delete rows that have been INACTIVE for over 6 months
    batch-size: 1000
    max-duration: PT2H
```

```java
@ConfigurationProperties("jobs.purge-inactive")
public record PurgeProperties(String cron, String zone, Period retention,
                              int batchSize, Duration maxDuration) {}
```

Each table is described by a `PurgeTarget`; list order is deletion order (children before parents):

```java
public record PurgeTarget(String table, String archiveTable) {}

@Configuration
@EnableConfigurationProperties(PurgeProperties.class)
class PurgeTargets {
    @Bean
    List<PurgeTarget> purgeTargets() {
        return List.of(
                new PurgeTarget("order_items", "order_items_archive"),
                new PurgeTarget("orders", "orders_archive"),
                new PurgeTarget("products", "products_archive"),
                new PurgeTarget("categories", "categories_archive"));
    }
}
```

The service does the real work, one transaction per batch:

```java
@Service
@Slf4j
public class InactivePurgeService {

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final List<PurgeTarget> targets;
    private final PurgeProperties props;
    private final Clock clock;

    public InactivePurgeService(JdbcTemplate jdbc, PlatformTransactionManager txManager,
                                List<PurgeTarget> targets, PurgeProperties props, Clock clock) {
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(txManager);
        this.targets = targets;
        this.props = props;
        this.clock = clock;
    }

    public void purgeAll() {
        Instant deadline = clock.instant().plus(props.maxDuration());
        OffsetDateTime cutoff = OffsetDateTime.now(clock).minus(props.retention());

        for (PurgeTarget target : targets) {
            long total = 0;
            int deleted;
            do {
                if (clock.instant().isAfter(deadline)) {
                    log.warn("Purge stopped at {} (time budget used up), {} rows so far", target.table(), total);
                    return;                                   // next run continues, since we delete by condition
                }
                deleted = tx.execute(status -> purgeBatch(target, cutoff));
                total += deleted;
            } while (deleted == props.batchSize());
            log.info("Purged {} rows from {}", total, target.table());
        }
    }

    private int purgeBatch(PurgeTarget t, OffsetDateTime cutoff) {
        // Table names come from internal config (never user input), so string formatting is fine here
        String sql = """
                WITH batch AS (
                    SELECT id FROM %1$s
                    WHERE status = 'INACTIVE' AND updated_at < ?
                    ORDER BY id
                    LIMIT ?
                    FOR UPDATE SKIP LOCKED
                ),
                archived AS (
                    INSERT INTO %2$s
                    SELECT src.*, now() FROM %1$s src JOIN batch b ON b.id = src.id
                    RETURNING id
                )
                DELETE FROM %1$s src USING archived a WHERE src.id = a.id
                """.formatted(t.table(), t.archiveTable());
        return jdbc.update(sql, cutoff, props.batchSize());
    }
}
```

The job only handles scheduling and the lock:

```java
@Component
@Slf4j
class InactivePurgeJob {
    private final InactivePurgeService service;

    InactivePurgeJob(InactivePurgeService service) {
        this.service = service;
    }

    @Scheduled(cron = "${jobs.purge-inactive.cron}", zone = "${jobs.purge-inactive.zone}")
    @SchedulerLock(name = "purge-inactive", lockAtMostFor = "PT3H", lockAtLeastFor = "PT1M")
    void run() {
        long start = System.nanoTime();
        log.info("purge-inactive started");
        try {
            service.purgeAll();
            log.info("purge-inactive finished in {} ms", (System.nanoTime() - start) / 1_000_000);
        } catch (RuntimeException e) {
            log.error("purge-inactive failed", e);   // + metric/alert
            throw e;
        }
    }
}
```

Why these choices:

- **`lockAtMostFor` (3h) is longer than `max-duration` (2h)** so the lock can't expire while the job is still running.
- **Delete by condition, in batches**: safe to rerun any number of times (idempotent), fine to stop halfway.
- **Archive and delete in the same transaction**: no row is ever deleted without being backed up first.

:::tradeoff[A once-a-year job or a nightly job with a data-driven condition]{level=mid}
**A warning about "once a year"** (e.g. a job that purges `INACTIVE` rows at 00:00 on June 1): `@Scheduled` doesn't catch up on missed runs, so if the app is mid-deploy on the night of May 31, you wait another 12 months. I'd suggest running **nightly** (`0 0 2 * * *`) with the same "INACTIVE for over 6 months" condition: small deletes each time, steady load, and a missed night is caught up the next. If the business really needs June 1, that's a question to clarify with whoever wrote the requirement (why June 1? is there a regulation behind it?).
:::

Suggested test: Testcontainers PostgreSQL; insert `ACTIVE`, recent `INACTIVE` and old `INACTIVE` rows; inject a fixed `Clock`; run `purgeAll()` with `batchSize = 2`; assert only the old `INACTIVE` rows disappear from the main table and show up in the archive; run it again and assert nothing changes.

## Interview questions

### Junior

:::interview[What's the difference between a soft delete and a hard delete? Why do you still need a hard-delete job?]{level=junior}
A soft delete only marks the row (`status = 'INACTIVE'` or `deleted_at`); the data stays in the table, so you can restore it, keep history, and foreign keys don't break. A hard delete removes the row. With soft deletes alone the table grows forever, indexes get bigger, queries and backups slow down, and you may even break personal-data regulations. So there's usually a periodic job that archives and then hard deletes rows that were soft deleted longer ago than the retention period.
:::

### Mid

:::interview[Why should archiving and deleting happen in the same transaction?]{level=mid}
So you never end up half done. If you archive first and delete in a separate transaction, a job that dies in between leaves rows in both tables (and a rerun archives them twice); if you delete first and the archive fails, the data is gone. In one transaction (for example a single statement with a data-modifying CTE in PostgreSQL), either both happen or neither does. If the backup goes to object storage you can't make it atomic, so you confirm the file is written and the row counts match before deleting.
:::

:::interview[How does `FOR UPDATE SKIP LOCKED` help a batched delete job?]{level=mid}
`FOR UPDATE` locks the selected rows so nobody changes them between archiving and deleting. `SKIP LOCKED` skips rows that another transaction has locked instead of waiting for them: the job never gets stuck behind a user's transaction, and if two runs ever overlap, each one takes a different set of rows instead of fighting over the same ones. It's available in PostgreSQL 9.5+ and MySQL 8.0+.
:::

:::interview[How do you pick the batch size for a delete job?]{level=mid}
Start around 500–5,000 rows depending on row width and the number of indexes, then measure: each batch should commit in well under a few seconds, hold locks briefly, and leave replication lag and WAL/binlog volume flat. Too small and the total runtime balloons from per-transaction overhead; too large and you're back to the problems of one giant DELETE. Add a short pause between batches and a cap on the total runtime.
:::

### Senior

:::interview[How would you delete 50 million old rows from a live production table?]{level=senior}
Not with a single DELETE. Index the filter; delete in small batches, each in a short transaction, archiving in the same transaction before deleting; pause between batches and watch replication lag; run off-peak with a time budget. Long term, partition by time so cleanup becomes DROP PARTITION.
:::

:::interview[How do you find out that a cron job has silently stopped running?]{level=senior}
Error logs and error alerts aren't enough: a job that doesn't run produces no errors. You need a **dead man's switch**: every successful run records a `job_last_success_timestamp` metric (or pings a heartbeat service), and you alert when that value is older than the schedule plus a margin (25 hours for a daily job). Add metrics for rows processed and run time so you also notice a job that runs but does nothing.
:::

## Useful phrases for interviews

- "I'd never delete millions of rows in one statement; I'd archive and delete in small batches, each in its own transaction."
- "We alert when the job hasn't reported success in a while, because a job that never runs doesn't log anything."
- "A soft delete keeps the row for a while; a scheduled purge hard deletes it once the retention period is over."
- "The archive insert and the delete run in one statement, so a row can never disappear without being backed up."
- "Each batch locks its rows with `FOR UPDATE SKIP LOCKED`, so it never waits on rows someone else is working on."
- "I tune the batch size so each batch commits in well under a second and replication lag stays flat."
- "Because the delete is driven by a condition, the job can stop anywhere and pick up where it left off on the next run."
- "For append-only data like logs and events, I'd partition by month and drop old partitions instead of deleting rows."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
