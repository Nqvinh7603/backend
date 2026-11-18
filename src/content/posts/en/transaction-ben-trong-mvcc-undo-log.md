---
title: "Transactions from the inside: WAL, MVCC and the undo log"
description: "Replaying all four isolation levels on MySQL 8.4 and PostgreSQL 16, how a write travels through the redo log, InnoDB's MVCC (undo log, read view, purge, and history list length measured in numbers) versus PostgreSQL's (xmin/xmax, dead tuples, VACUUM)."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [mvcc, undo-log, history-list-length, wal, isolation-level, vacuum]
---

> **Transactions and locking in depth** series: **1. Transactions from the inside** · [2. Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim) · [3. Locks in InnoDB](/en/posts/innodb-lock-va-data-locks) · [4. Optimistic, pessimistic and the booking lab](/en/posts/optimistic-va-pessimistic-locking)

The post on [transactions, isolation levels and locking](/en/posts/transaction-isolation-locking) answered the "how do I use it" question: what ACID means, which anomaly each isolation level prevents, when to lock a row. This post goes one level down: **what the database actually does underneath** to keep those promises, and why that very machinery means a transaction left open too long slows down the whole system.

Four main parts:

1. Replaying the anomalies at all four isolation levels on MySQL 8.4 and PostgreSQL 16, and seeing where real results differ from the textbook table.
2. How an `UPDATE` travels through the redo log, the buffer pool and the disk (write-ahead logging).
3. MVCC in InnoDB: the undo log, read views, purge, and the measurable cost of a long history list.
4. MVCC in PostgreSQL: versions living inside the table itself, `xmin`/`xmax` and VACUUM.

Part 2 of the series, [Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim), uses this understanding to find and fix the four kinds of problem transaction you meet in production.

Every number in this post comes from experiments I ran in Docker (MySQL 8.4.11, PostgreSQL 16.14) with JDK 21. Read [transactions, isolation levels and locking](/en/posts/transaction-isolation-locking) first.

## 1. Replaying the four isolation levels

The "which level prevents which anomaly" table in textbooks follows the SQL standard. Every database implements it differently, so the reliable way to know is to run it. I wrote a Java program that opens **two connections**, each driven by its own thread, and pushes statements in exactly the time order of the scenario. If a statement hasn't finished after 400 ms, it's recorded as "blocked" (waiting for a lock) and the next step of the other transaction runs. The full code is in the Exercises section.

Data: an `acct` table with 3 rows, each with `balance = 100`, two of them with `on_call = TRUE`.

| Scenario | Level | MySQL 8.4 | PostgreSQL 16 |
| --- | --- | --- | --- |
| Dirty read: T1 writes without committing, T2 reads | RU | **T2 sees 0** | T2 sees 100 |
| | RC, RR | sees 100 | sees 100 |
| | SERIALIZABLE | T2 **blocks** until T1 finishes | sees 100 |
| Non-repeatable read: T1 reads twice, T2 updates and commits in between | RU, RC | **100 then 50** | **100 then 50** |
| | RR, SER | 100 then 100 | 100 then 100 |
| Phantom: T1 counts twice, T2 inserts and commits in between | RU, RC | **3 then 4** | **3 then 4** |
| | RR | 3 then 3 | 3 then 3 |
| | SER | 3 then 3, T2's insert **blocks** until T1 commits | 3 then 3, nobody blocks |
| Lost update: both read 100, compute in the app, then write | RU, RC | **110 left** (the +50 is lost) | **110 left** |
| | RR | **110 left** | T1 fails with `could not serialize access due to concurrent update` |
| | SER | T2 blocks, T1 is chosen as the **deadlock** victim | T1 gets a serialization error |
| Write skew: two doctors both see 2 on call, each takes themselves off | RU, RC, RR | **0 on call** | **0 on call** |
| | SER | T2 hits a **deadlock**, 1 left on call | T2 fails at commit (`read/write dependencies`), 1 left on call |

Reading this table brings out a few points that the course slides (and plenty of articles) get not quite right.

:::pitfall[READ UNCOMMITTED is not a "fast mode" for logging systems]{level=mid}
A common suggestion: use READ UNCOMMITTED for a high-frequency logging system because "speed matters more than accuracy". The argument is wrong in two ways.

- With MVCC, readers already **don't block** writers (and vice versa) at RC and RR. Skipping committed versions doesn't make inserts any faster. What makes a logging system slow is fsync, indexes and transaction size, not the isolation level.
- PostgreSQL has **no real** READ UNCOMMITTED: set RU and it still behaves as READ COMMITTED (in the table above, T2 still sees 100).

RU has only narrow uses, for example peeking at the progress of a running batch on MySQL when you accept that the numbers might be rolled back.
:::

:::pitfall[SERIALIZABLE in MySQL and PostgreSQL works by two different mechanisms]{level=senior}
"SERIALIZABLE locks every row it reads" is only true for **InnoDB**: with autocommit off, every plain `SELECT` is silently turned into `SELECT ... FOR SHARE`, so writers have to wait for readers. In the experiment, lost update and write skew at MySQL SERIALIZABLE both ended in a **deadlock** (both sides hold S locks, both request X locks).

PostgreSQL uses **Serializable Snapshot Isolation (SSI)**: nobody blocks; the database tracks read/write dependencies between transactions and **aborts** one when it detects a dangerous cycle (SQLState `40001`). The consequence on both databases: choosing SERIALIZABLE means the application **must retry the whole transaction**. "SERIALIZABLE is rarely used" is fairer for MySQL; on PostgreSQL, SSI plus retry is a reasonable choice for business rules with write skew that are hard to lock explicitly.
:::

Two more things worth remembering:

- **InnoDB's REPEATABLE READ does not prevent lost updates**, while PostgreSQL's REPEATABLE READ does (it raises an error so you retry). This is a classic senior interview question.
- The suggestion "use READ COMMITTED for financial systems" is only half right: RC prevents dirty reads, but money still disappears if the code reads, computes and writes in the application (the lost update row above). Correctness of money comes from atomic `UPDATE` statements, row locks or versions, not from the isolation level. [Part 4](/en/posts/optimistic-va-pessimistic-locking) of the series measures this on a booking exercise.

## 2. The path of a write: write-ahead logging

Durability sounds simple ("once committed, never lost"), but if every commit had to write the 16 KB data page straight to its place on disk, the database would be very slow: those are random writes. Most databases solve this with **write-ahead logging (WAL)**: first append a record describing the change to a **sequential log**, change the page in memory, and write the real data page to disk later.

```mermaid
flowchart LR
  A[UPDATE] --> B[Change the page in the buffer pool]
  B --> C[Append a redo record to the log buffer]
  C --> D[COMMIT: write and fsync the redo log]
  D --> E[Return OK to the client]
  B -.-> F[Dirty page flushed to the data file later]
```

In InnoDB the pieces are:

- **Buffer pool**: memory holding data and index pages. An `UPDATE` changes a page here, and the page becomes "dirty".
- **Redo log**: a sequential log where each record has an ever-increasing **LSN** (log sequence number). At commit, InnoDB writes the redo log to disk and fsyncs it (with `innodb_flush_log_at_trx_commit = 1`). Since MySQL 8.0.30 its size is set with `innodb_redo_log_capacity`.
- **Checkpoint**: a background process gradually flushes dirty pages to the data files; once every page with an LSN below the checkpoint is safely on disk, that part of the redo log can be reused.
- **Doublewrite buffer**: a 16 KB page can be half-written if power fails mid-write (a torn page). InnoDB writes the page to the doublewrite area first and then to its real location, so recovery always has one intact copy.

After a crash, InnoDB reads the redo log from the last checkpoint and **redoes** every change that hadn't reached the data files yet, then uses the undo log to **undo** transactions that never committed. PostgreSQL does the same with its WAL (`pg_wal`), relying on `full_page_writes` instead of a doublewrite buffer.

:::til[Group commit: many transactions share a single fsync]{level=senior}
fsync is expensive (from about 0.1 ms to a few ms depending on the drive). If each commit did its own fsync, throughput would be capped by the number of fsyncs per second. Both InnoDB and PostgreSQL batch transactions that commit at nearly the same time into **one fsync** (group commit), so with many concurrent writers commit throughput goes up while full durability is kept. On MySQL with a binlog, a commit goes through a two-phase commit between the redo log and the binlog; `sync_binlog = 1` together with `innodb_flush_log_at_trx_commit = 1` is the safe pair for money data.
:::

The interview takeaway: the **redo log** serves durability (redo what was committed), the **undo log** serves atomicity and MVCC (undo what wasn't committed, rebuild old versions). They're different things and often get mixed up.

## 3. MVCC in InnoDB: a chain of versions in the undo log

MVCC (multi-version concurrency control) lets readers see a **consistent snapshot** without waiting for writers. Here's how InnoDB does it.

**Every row has hidden columns.** A record in the clustered index carries `DB_TRX_ID` (the id of the transaction that last changed it) and `DB_ROLL_PTR` (a pointer to the undo record holding the previous version). A table without a primary key also gets `DB_ROW_ID`.

**Every change creates an undo record.** The newest version always lives in the clustered index itself. Old versions aren't stored as whole rows; they are **rebuilt** by applying undo records backwards along the `DB_ROLL_PTR` chain. Saying "a version of a row is called an undo log" (as the slides do) is imprecise: an undo record is **the recipe for going back** to the previous version.

```mermaid
flowchart LR
  R["Clustered index: v4 (trx 104)"] -->|roll ptr| U3["undo: v4 back to v3 (trx 103)"]
  U3 -->|roll ptr| U2["undo: v3 back to v2 (trx 102)"]
  U2 -->|roll ptr| U1["undo: v2 back to v1 (trx 101)"]
```

**A read view decides which version is visible.** When a consistent read starts, InnoDB creates a read view containing the list of active transactions, the smallest id among them, and the next id to be assigned. For each version, if `DB_TRX_ID` belongs to a transaction that committed **before** the read view was created (or to yourself), it's visible; otherwise InnoDB walks further down the undo chain to an older version.

**When the read view is created** is where the slides are a bit too terse ("a snapshot is created at SELECT"):

- REPEATABLE READ: at the **first consistent read** of the transaction, not at `START TRANSACTION`. To create it at the start, use `START TRANSACTION WITH CONSISTENT SNAPSHOT`.
- READ COMMITTED: a fresh one for **every statement**.
- Locking reads (`FOR UPDATE`, `FOR SHARE`) and `UPDATE`/`DELETE` **don't use** a read view: they are *current reads*, which always read the latest committed version and lock it.

:::pitfall[In one REPEATABLE READ transaction, a plain SELECT and a SELECT FOR UPDATE can return different results]{level=senior}
At InnoDB RR, `SELECT balance FROM wallet WHERE id = 1` reads through the read view (the snapshot from the first read), while `SELECT ... FOR UPDATE` or `UPDATE` is a current read of the latest committed version. If another transaction committed a change after your snapshot, two statements in the same transaction see two different values. In the experiment in section 3.1, on the same row a plain read saw `v = 100000` while a `FOR SHARE` read saw `v = 120000`. So any business decision based on a value you'll write back must use a current read (or live inside the `UPDATE`'s own condition), not a plain `SELECT`.
:::

**Purge cleans up old versions.** Once a transaction has committed and **no read view** needs its old versions any more, a background purge thread removes those undo records (and physically removes rows that were `DELETE`d, which until then are only delete-marked). Undo pages live in the buffer pool like data pages, so a bloated undo takes memory away from real data.

### 3.1. History list length: measuring the cost of an old snapshot

**History list length (HLL)** is the number of undo records from committed transactions that haven't been purged yet. HLL grows when an old read view holds them back. You see it in `SHOW ENGINE INNODB STATUS` (the `History list length` line) or in `information_schema.innodb_metrics` as the `trx_rseg_history_len` metric.

My experiment on MySQL 8.4:

1. Session A opens a transaction, reads the `hot` row once (creating a read view), then waits.
2. Session B runs 20,000 `UPDATE hot SET v = v + 1` statements, each autocommitted.
3. Session A reads the row again.

| Moment | HLL | Time for one read of the `hot` row in session A |
| --- | --- | --- |
| Before the experiment | 46 | 0.43 ms (first read) |
| After 20,000 updates, A still open | **20,001** | **26.8 ms** (next read 10.5 ms) |
| Same moment, A reads `FOR SHARE` (latest version) | | 0.2 ms |
| A commits, a few seconds later | **0** | |

A primary-key read of **a single row** became about 60 times slower, because InnoDB had to walk back through 20,000 undo records to rebuild the version A's read view was allowed to see. The book *Efficient MySQL Performance* (Daniel Nichter) shows the same trend: one query's response time went from about 0.2 ms at an HLL of 0 to about 8.5 ms at an HLL of roughly 11,500. There's no universal threshold; what should page someone is **HLL rising steadily without coming back down**, because that almost always means a transaction has been left open too long.

:::pitfall[A read-only transaction can still slow down the whole database]{level=senior}
Many people think a transaction with only `SELECT`s is harmless. At REPEATABLE READ it holds a read view; as long as it stays open, InnoDB can't purge any old versions newer than that read view, on any table. HLL climbs, undo takes over the buffer pool, and snapshot reads have to walk long undo chains. Typical sources: a report running for hours in one transaction, a `mysql` session on a developer's laptop left after `BEGIN`, or a connection leaked in the pool with a transaction still open. Alerting on HLL (or on the age of the oldest transaction in `information_schema.innodb_trx`) catches this kind of bug before users notice the slowdown.
:::

## 4. MVCC in PostgreSQL: versions live in the table

PostgreSQL has no undo log. Every `UPDATE` **writes a new copy of the row** (a tuple) into the table and marks the old one as no longer current. Each tuple carries `xmin` (the transaction that created it) and `xmax` (the transaction that deleted or replaced it, 0 if it's alive). An experiment with the `pageinspect` extension:

```sql
SELECT xmin, xmax, ctid, v FROM hot;      -- 832 | 0 | (0,1) | 0
BEGIN; UPDATE hot SET v = 1 WHERE id = 1; COMMIT;   -- transaction 833
SELECT lp, t_xmin, t_xmax, t_ctid FROM heap_page_items(get_raw_page('hot', 0));
--  lp | t_xmin | t_xmax | t_ctid
--   1 |    832 |    833 | (0,2)    <- old version, replaced by 833, points to the new one
--   2 |    833 |      0 | (0,2)    <- current version
```

A transaction sees a tuple if its `xmin` committed before the transaction's snapshot and its `xmax` didn't. Dead tuples are cleaned up by **VACUUM**, usually by autovacuum in the background.

The same kind of incident as in InnoDB: a REPEATABLE READ transaction opens and sits idle, another session updates the row 5,000 times, then `VACUUM VERBOSE` runs:

```text
tuples: 0 removed, 5001 remain, 5000 are dead but not yet removable
```

A `pg_stat_activity` query points at the culprit through `backend_xmin` (the oldest snapshot that backend is holding):

```sql
SELECT pid, state, now() - xact_start AS xact_age, backend_xmin, left(query, 40)
FROM pg_stat_activity
WHERE backend_xmin IS NOT NULL AND pid <> pg_backend_pid()
ORDER BY xact_start;
```

:::tradeoff[InnoDB's undo log or PostgreSQL's in-table versions]{level=senior}
- **InnoDB (undo log):** the table only holds the latest version, so it doesn't bloat from updates. In exchange, reading an old snapshot means walking the undo chain (slow when HLL is large), and **rolling back a big transaction is expensive** because every undo record has to be applied; killing a transaction that ran for an hour can take about as long to roll back.
- **PostgreSQL (tuples in the table):** rollback is almost instant (the transaction is simply marked aborted), and reading any version is a direct tuple read. In exchange, tables and indexes **bloat** with updates, VACUUM must keep up, and since transaction ids are 32-bit, old tuples must be "frozen" to avoid wraparound. Updates that don't touch indexed columns and fit in the same page use **HOT updates** (no index changes), so a lower `fillfactor` helps update-heavy tables.

Both share one enemy: **long-open transactions**, because they block purge (InnoDB) or VACUUM (PostgreSQL). How to find and deal with them is in [part 2](/en/posts/transaction-gay-hai-va-cach-tim).
:::

## Exercises

### Exercise 1: Replay the isolation level scripts

**Task (paraphrased):** rebuild the dirty read, non-repeatable read and phantom read scenarios for each isolation level and observe the results, instead of memorizing the table.

**Solution:** I extended it with lost update and write skew and ran it on both MySQL and PostgreSQL. The tricky part is driving two transactions in exact time order, and recognizing when a statement **blocks** without hanging the whole program. Each session gets a single-thread executor; each step submits a statement to it and waits at most 400 ms.

```java
static final class Session implements AutoCloseable {
    final Connection c;
    final ExecutorService ex = Executors.newSingleThreadExecutor();
    Future<?> last = CompletableFuture.completedFuture(null);

    Session(Connection c) { this.c = c; }

    /** Run one step; if it isn't done after 400 ms, treat it as waiting for a lock. */
    String run(String sql) {
        last = ex.submit(() -> exec(sql));
        try { return String.valueOf(last.get(400, TimeUnit.MILLISECONDS)); }
        catch (TimeoutException e) { return "(blocked)"; }
        catch (ExecutionException e) { return "ERROR: " + e.getCause().getMessage(); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); return "interrupted"; }
    }

    /** Wait for a previously blocked step to finish (after the other transaction ends). */
    String awaitLast() throws Exception { return String.valueOf(last.get(10, TimeUnit.SECONDS)); }

    Object exec(String sql) throws SQLException {
        try (Statement st = c.createStatement()) {
            if (!st.execute(sql)) return "ok(" + st.getUpdateCount() + ")";
            try (ResultSet rs = st.getResultSet()) {
                List<String> rows = new ArrayList<>();
                while (rs.next()) rows.add(rs.getString(1));
                return rows;
            }
        }
    }

    @Override public void close() throws Exception { c.rollback(); c.close(); ex.shutdownNow(); }
}

// Lost update scenario: both read, each computes in the application, then writes
static String lostUpdate(Session t1, Session t2) throws Exception {
    int b1 = firstInt(t1.run("SELECT balance FROM acct WHERE id = 1"));
    int b2 = firstInt(t2.run("SELECT balance FROM acct WHERE id = 1"));
    String w2 = t2.run("UPDATE acct SET balance = " + (b2 + 50) + " WHERE id = 1");
    String c2 = t2.run("COMMIT");
    String w1 = t1.run("UPDATE acct SET balance = " + (b1 + 10) + " WHERE id = 1");
    String c1 = t1.run("COMMIT");
    if (w2.equals("(blocked)")) w2 = t2.awaitLast();
    return "T2 " + w2 + "/" + c2 + ", T1 " + w1 + "/" + c1;
}
```

Each scenario runs four times, each time with two fresh connections set up with `setTransactionIsolation(...)` and `setAutoCommit(false)`, plus `innodb_lock_wait_timeout = 2` (MySQL) or `lock_timeout = '2s'` (PostgreSQL) so a blocked statement doesn't wait 50 seconds. The result is the table in section 1. The most useful lesson isn't in the textbook anomalies but in the last two rows: lost update and write skew get through MySQL's RR, and at SERIALIZABLE the two databases "say no" in two different ways (deadlock versus serialization error), so the code must retry the whole transaction.

### Exercise 2: Alerting on HLL

**Task (my own addition):** when should you raise an alarm about history list length?

**Solution:** collect `trx_rseg_history_len` from `information_schema.innodb_metrics` every 15 seconds (Prometheus's mysqld_exporter has it). Two alerts: (1) HLL stays several times above the system's normal baseline for 10 minutes, (2) the age of the oldest transaction in `innodb_trx` exceeds a threshold (say 5 minutes for OLTP). The second usually fires first and points straight at the culprit; the first also catches many medium-sized transactions piling up.

## Interview questions

### Junior

:::interview[How do the redo log and the undo log differ?]{level=junior}
The redo log records changes so that, after a crash, the database can **redo** what was committed but hadn't reached the data files yet: it serves durability. The undo log records how to **go back** to the previous version: it's used to roll back uncommitted transactions (atomicity) and to rebuild old versions for snapshot reads (MVCC).
:::

:::interview[Why does a database write the log before the data files?]{level=junior}
Writing the log is a sequential append, much faster than random writes of individual pages to their exact place. A commit only needs the log safely on disk; data pages are written later in batches. After a crash, the database reads the log to redo whatever is missing. That's write-ahead logging.
:::

### Mid

:::interview[When does InnoDB create the read view at REPEATABLE READ and at READ COMMITTED?]{level=mid}
RR: at the first consistent read of the transaction (not at `BEGIN`), and it's reused until the end; to create it at the start, use `START TRANSACTION WITH CONSISTENT SNAPSHOT`. RC: a new read view for every statement. Locking reads and `UPDATE`/`DELETE` don't use a read view; they read the latest version (a current read).
:::

:::interview[Why can two reads of the same row in one MySQL REPEATABLE READ transaction return different results?]{level=mid}
If one is a plain `SELECT` (a snapshot read) and the other is `SELECT ... FOR UPDATE`/`FOR SHARE` (a current read of the latest committed version). RR only promises repeatability for consistent reads. That's why a decision you're going to write back must be based on a current read, or sit directly in the `UPDATE`'s `WHERE` clause.
:::

### Senior

:::interview[History list length keeps growing. How do you investigate?]{level=senior}
HLL is the number of committed undo records not yet purged; steady growth almost always means an old read view. Look at `information_schema.innodb_trx` ordered by `trx_started` to find the oldest transaction, join it with the processlist and `performance_schema.events_statements_current` to get the connection, host and last statement. If it's a leaked connection or a forgotten session, kill it (accepting the rollback time) and fix the root cause in the application. If there's no old transaction, check whether purge keeps up with the write load (`innodb_purge_threads`). Then add alerts on HLL and on transaction age.
:::

:::interview[Compare MVCC in InnoDB and PostgreSQL, and the operational consequences of each.]{level=senior}
InnoDB keeps the latest version in the clustered index and rebuilds old versions from the undo log; tables don't bloat, but old snapshots read slowly when undo chains are long, and rolling back a big transaction takes a long time. PostgreSQL writes a new tuple per update, marked with `xmin`/`xmax`; rollback is instant, but tables and indexes bloat, it depends on VACUUM, needs freezing to avoid wraparound, and should take advantage of HOT updates. Both suffer from long-open transactions because those block cleanup of old versions.
:::

:::interview[You choose SERIALIZABLE on PostgreSQL for a business flow. What does the application need?]{level=senior}
SSI doesn't block; it aborts a transaction when it detects a conflict, with SQLState `40001`, sometimes right at `COMMIT`. The application needs a retry loop wrapped **outside** the transaction boundary, with a cap on attempts and randomized backoff; the transaction body must be safe to rerun (no emails, no external API calls inside). Keep transactions short to reduce conflicts, and declare read-only transactions `READ ONLY` (or `DEFERRABLE` for long reports) to cut false positives.
:::

## Useful phrases for interviews

- "The redo log is about durability; the undo log is about rollback and old versions for MVCC."
- "Write-ahead logging turns random page writes into a sequential append at commit time."
- "In InnoDB the read view is created at the first consistent read, not at BEGIN."
- "A plain SELECT reads the snapshot, but SELECT FOR UPDATE is a current read of the latest committed row."
- "A transaction left open holds back purge, so the history list grows and snapshot reads slow down."
- "In my test, one primary-key read went from under half a millisecond to about 27 milliseconds with twenty thousand unpurged versions."
- "PostgreSQL keeps old versions in the table itself, so the trade-off is bloat and VACUUM instead of undo chains."
- "On MySQL, SERIALIZABLE turns plain reads into shared locks; on PostgreSQL it's SSI, which aborts instead of blocking."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
