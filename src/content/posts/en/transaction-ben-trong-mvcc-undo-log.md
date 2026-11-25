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

This post goes below isolation levels: what the database does to keep a transaction's promises, and why one transaction left open too long slows down the whole system. Afterwards you can explain redo, undo and MVCC, and measure the cost of an old snapshot. Read the post on [transactions, isolation levels and locking](/en/posts/transaction-isolation-locking) first.

:::summary
- InnoDB's REPEATABLE READ does **not** prevent lost updates; PostgreSQL's does (it raises an error so you retry).
- SERIALIZABLE: MySQL locks rows it reads (deadlock-prone), PostgreSQL uses SSI (aborts one side); both need a retry.
- Redo log replays what committed (durability); undo log undoes what didn't and rebuilds old versions (atomicity, MVCC).
- At RR the read view is created at the first read, not at `BEGIN`; `FOR UPDATE`/`UPDATE` read the latest version.
- InnoDB keeps old versions in the undo log; PostgreSQL keeps them in the table itself (hence VACUUM).
- Trap #1: a long-open transaction, even read-only, blocks cleanup; 20,000 unpurged versions made one read ~60× slower.

**Picture it:** the table is the current page of a document, the undo log its edit history; while someone still reads an old version, nobody may delete the history.
:::

::::sheet
### Isolation levels, actually run
The "which level stops which anomaly" table is the SQL standard; each database implements it differently. Running it on **MySQL 8.4** and **PostgreSQL 16** shows three differences.

| Difference | MySQL InnoDB | PostgreSQL |
| --- | --- | --- |
| READ UNCOMMITTED | Real dirty reads | Behaves like READ COMMITTED |
| Lost update under RR | Not stopped, +50 lost | Errors so you retry |
| SERIALIZABLE | Locks rows read, deadlocks | SSI, aborts one side |

### Write-ahead logging
A commit only needs a sequential **redo log** write plus fsync; data pages reach disk later. After a crash, redo is replayed and uncommitted work undone via undo.

```mermaid
flowchart TD
  A["UPDATE"] --> B["Change page in buffer pool"]
  B --> C["Write redo to log buffer"]
  C --> D["COMMIT: fsync redo log"]
  D --> E["Return OK"]
  B -.-> F["Dirty page flushed later"]
```

### MVCC in InnoDB
The row in the table is always the newest version; old versions are rebuilt by applying the **undo** chain backwards. The **read view** decides which version a read sees.

- Hidden columns `DB_TRX_ID`, `DB_ROLL_PTR` pointing into undo
- RR: read view created at the first read
- RC: a fresh read view per statement
- `FOR UPDATE`, `UPDATE`: current read, newest version

### Long-open transactions
One long-open transaction, even read-only, blocks **purge** from cleaning old versions in every table. Measure it with the **history list length** (HLL).

| Moment | HLL | One read |
| --- | --- | --- |
| Before | 46 | 0.43 ms |
| After 20,000 updates, A still open | 20,001 | 26.8 ms |
| A commits | 0 | |

### InnoDB vs PostgreSQL
PostgreSQL has no undo log: each `UPDATE` writes a new version right in the table, and the old one becomes a **dead tuple** awaiting VACUUM.

| | InnoDB | PostgreSQL |
| --- | --- | --- |
| Old versions live in | Undo log | The table itself |
| Large rollback | Very costly | Almost instant |
| Cleanup | Purge | VACUUM, table bloats |

### Remember
- Redo: replay what committed (durability).
- Undo: roll back what didn't, rebuild old versions (atomicity, MVCC).
- SERIALIZABLE on both needs a whole-transaction retry.
- The shared enemy: long-open transactions.
### Interview points
- Redo vs undo log? → Replay committed work; undo uncommitted, rebuild old versions.
- HLL keeps rising? → Find the oldest transaction in `innodb_trx`, end it.
- SERIALIZABLE on PostgreSQL needs? → A retry loop on error `40001`.
### Common mistakes
- Trusting InnoDB RR to stop lost updates: read-compute-write in the app loses money.
- Deciding from a plain `SELECT` then writing, instead of reading `FOR UPDATE`.
- A forgotten `BEGIN` on a dev machine, a leaked connection in the pool.
::::

## 1. Replaying the four isolation levels

**Key idea:** the textbook table is the SQL standard; running it shows differences at READ UNCOMMITTED, lost update at RR, and how SERIALIZABLE says no.

| Anomaly | When two transactions interleave |
| --- | --- |
| **Dirty read** | You see data someone else hasn't committed |
| **Non-repeatable read** | Reading a row twice gives two values |
| **Phantom** | Counting twice, the second count includes a row someone just inserted |
| **Lost update** | Both read, compute in the app and write; the later write wipes out the earlier one |
| **Write skew** | Both read the same data, then write two different rows that together break a rule |

Measured on Docker (MySQL 8.4.11, PostgreSQL 16.14) with JDK 21, two connections interleaved.

| Where reality differs | MySQL 8.4 (InnoDB) | PostgreSQL 16 |
| --- | --- | --- |
| READ UNCOMMITTED | real dirty read: T2 sees 0 | behaves as READ COMMITTED: T2 sees 100 |
| Lost update at RR | **not prevented**: +50 is lost | T1 fails with `could not serialize access due to concurrent update` |
| Write skew at RU, RC, RR | not prevented: 0 on call | not prevented: 0 on call |
| SERIALIZABLE | reads become locks, ends in **deadlock** | SSI: nobody waits, one side is aborted |

:::pitfall[SERIALIZABLE in MySQL and PostgreSQL works by two different mechanisms]{level=senior}
InnoDB locks every row read (deadlocks), PostgreSQL's SSI aborts one side (SQLState `40001`): both **must retry the whole transaction**.
:::

Correct money comes from atomic `UPDATE` statements, row locks or versions, not from the isolation level ([part 4](/en/posts/optimistic-va-pessimistic-locking)).

::::deep[Full results: 5 anomalies × 4 levels on MySQL 8.4 and PostgreSQL 16]
Data: an `acct` table with 3 rows, each with `balance = 100`, two of them with `on_call = TRUE`. Code is in Exercise 1. A statement not finished after 400 ms is recorded as "blocked" (waiting for a lock).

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

Example of a write-skew rule: "at least one doctor on call".

**SERIALIZABLE in detail.** "SERIALIZABLE locks every row it reads" is only true for **InnoDB**. With autocommit off, every plain `SELECT` is silently turned into `SELECT ... FOR SHARE`, so writers wait for readers. In the experiment, lost update and write skew here ended in a **deadlock** (both sides hold S locks, both request X locks). PostgreSQL uses **Serializable Snapshot Isolation (SSI)**: nobody blocks; the database tracks read/write dependencies and **aborts** one side when it finds a dangerous cycle. "SERIALIZABLE is rarely used" is fairer for MySQL; on PostgreSQL, SSI plus retry is reasonable for write skew that is hard to lock explicitly.

**Lost update and READ COMMITTED.** Lost update at InnoDB's REPEATABLE READ is a classic senior interview question. "Use READ COMMITTED for financial systems" is only half right: money still disappears if the code reads, computes and writes in the application. Part 4 measures this on a booking exercise.

:::pitfall[READ UNCOMMITTED is not a "fast mode" for logging systems]{level=mid}
A common suggestion: use READ UNCOMMITTED for a logging system because "speed matters more than accuracy". The argument is wrong in two ways.

- With MVCC, at RC and RR readers already **don't block** writers and vice versa. Skipping committed versions doesn't make inserts faster. What makes logging slow is fsync, indexes and transaction size.
- PostgreSQL has **no real** READ UNCOMMITTED: set RU and it still behaves as READ COMMITTED.

RU has only narrow uses, for example peeking at a running batch on MySQL when you accept the numbers might be rolled back.
:::
::::

## 2. The path of a write: write-ahead logging

**Key idea:** a commit only appends to a sequential log and fsyncs; the data page reaches disk later (WAL).

Writing the 16 KB page to its exact place on every commit is a random write, which is slow; appending to a log is fast.

```mermaid
flowchart LR
  A[UPDATE] --> B[Change the page in the buffer pool]
  B --> C[Append a redo record to the log buffer]
  C --> D[COMMIT: write and fsync the redo log]
  D --> E[Return OK to the client]
  B -.-> F[Dirty page flushed to the data file later]
```

| Piece | Role |
| --- | --- |
| **Buffer pool** | Memory holding data and index pages; an `UPDATE` changes a page here and it becomes "dirty" |
| **Redo log** | Sequential log, written and fsynced at commit (with `innodb_flush_log_at_trx_commit = 1`) |
| **After a crash** | **Redo** what hadn't reached the data files, then use undo to **undo** uncommitted transactions; PostgreSQL does the same with its WAL (`pg_wal`) |

::::deep[Inside InnoDB: LSN, checkpoint, doublewrite and group commit]
The redo log and the undo log often get mixed up. WAL is like a shopkeeper who writes every order in a ledger first and tidies the stockroom at the end of the day: after a power cut, the ledger says what to redo.

- **LSN** (log sequence number): an ever-increasing number on each redo record. Since MySQL 8.0.30 the redo log size is set with `innodb_redo_log_capacity`.
- **Checkpoint**: a background process gradually flushes dirty pages to the data files. Pages with an LSN below the checkpoint are safely on disk, so that part of the redo log can be reused. After a crash, InnoDB reads the redo log **from the last checkpoint**.
- **Doublewrite buffer**: a 16 KB page can be half-written if power fails (a torn page). InnoDB writes the page to the doublewrite area first and then to its real location, so recovery always has one intact copy. PostgreSQL relies on `full_page_writes` instead.

:::til[Group commit: many transactions share a single fsync]{level=senior}
fsync is expensive (about 0.1 ms to a few ms depending on the drive). If each commit did its own fsync, throughput would be capped by fsyncs per second. Both InnoDB and PostgreSQL batch transactions that commit at nearly the same time into **one fsync** (group commit), so throughput goes up while full durability is kept.

On MySQL with a binlog, a commit goes through a two-phase commit between the redo log and the binlog. `sync_binlog = 1` together with `innodb_flush_log_at_trx_commit = 1` is the safe pair for money data.
:::
::::

## 3. MVCC in InnoDB: a chain of versions in the undo log

**Key idea:** the row in the table is always the newest version; old ones are rebuilt from the undo chain, and the read view decides which version a read sees.

**MVCC** (multi-version concurrency control): keep several versions so readers don't wait for writers.

| Piece | What it is |
| --- | --- |
| `DB_TRX_ID` | Hidden column: id of the transaction that last changed the row |
| `DB_ROLL_PTR` | Hidden column: points to the undo record holding the previous version |
| Undo record | **The recipe for going back** to the previous version (like Ctrl+Z), not a whole row |

```mermaid
flowchart LR
  R["Clustered index: v4 (trx 104)"] -->|roll ptr| U3["undo: v4 back to v3 (trx 103)"]
  U3 -->|roll ptr| U2["undo: v3 back to v2 (trx 102)"]
  U2 -->|roll ptr| U1["undo: v2 back to v1 (trx 101)"]
```

A **read view** is the snapshot for reading: a version is visible if its `DB_TRX_ID` committed **before** the read view was created (or is your own); otherwise InnoDB walks on to an older one.

| Read | Read view created |
| --- | --- |
| REPEATABLE READ | At the **first consistent read**, not at `START TRANSACTION` |
| READ COMMITTED | Every statement |
| `FOR UPDATE`, `FOR SHARE`, `UPDATE`, `DELETE` | None: a *current read* of the latest committed version, with a lock |

:::pitfall[In one REPEATABLE READ transaction, a plain SELECT and a SELECT FOR UPDATE can return different results]{level=senior}
In section 3.1, a plain read saw `v = 100000` and `FOR SHARE` saw `v = 120000`; a value you'll write back must come from a current read.
:::

**Purge** removes undo records once no read view needs them, and physically removes `DELETE`d rows.

::::deep[Hidden columns, read view and purge in detail]
- A table without a primary key also gets `DB_ROW_ID`.
- Old versions are rebuilt by following the `DB_ROLL_PTR` chain and applying each undo record backwards. The common line "a version of a row is called an undo log" is imprecise.
- A read view holds the list of active transactions, the smallest id among them and the next id to be assigned. Often shortened to "a snapshot is created at SELECT". To create it immediately, use `START TRANSACTION WITH CONSISTENT SNAPSHOT`.
- At InnoDB RR, `SELECT balance FROM wallet WHERE id = 1` reads through the read view, while `SELECT ... FOR UPDATE` or `UPDATE` reads the latest committed version. If another transaction committed after your snapshot, two statements in the same transaction see two different values. The decision can also live inside the `UPDATE`'s own condition.
- `DELETE`d rows are only delete-marked until purge. Undo pages live in the buffer pool, so a bloated undo takes memory away from real data.
::::

### 3.1. History list length: measuring the cost of an old snapshot

**Key idea:** HLL is the number of committed undo records not yet purged; rising steadily almost always means a transaction was left open too long.

See it in `SHOW ENGINE INNODB STATUS` (the `History list length` line) or as `trx_rseg_history_len` in `information_schema.innodb_metrics`. The experiment: A reads the `hot` row and waits, B runs 20,000 autocommitted `UPDATE`s.

| Moment | HLL | One read of `hot` by session A |
| --- | --- | --- |
| Before the experiment | 46 | 0.43 ms |
| After 20,000 updates, A still open | **20,001** | **26.8 ms** (10.5 ms on the next read) |
| Same moment, A reads `FOR SHARE` (latest version) | | 0.2 ms |
| A commits, a few seconds later | **0** | |

Reading **a single row** got ~60 times slower because InnoDB walked back 20,000 undo records.

:::pitfall[A read-only transaction can still slow down the whole database]{level=senior}
Its read view blocks purge **on any table**; alert on HLL or on the age of the oldest transaction in `information_schema.innodb_trx`.
:::

::::deep[HLL experiment, the book's numbers and sources of long-open transactions]
1. Session A opens a transaction, reads the `hot` row once (creating a read view), then waits.
2. Session B runs 20,000 `UPDATE hot SET v = v + 1` statements, each autocommitted.
3. Session A reads the row again, both as a snapshot read and with `FOR SHARE`.

It's a primary-key read; InnoDB had to rebuild the version A's read view may see.

The book *Efficient MySQL Performance* (Daniel Nichter) shows the same trend: one query's response time went from about 0.2 ms at an HLL of 0 to about 8.5 ms at an HLL of roughly 11,500.

There's no universal HLL threshold. What should page someone is **HLL rising steadily without coming back down**.

A transaction with only `SELECT`s at REPEATABLE READ still holds a read view. As long as it stays open, InnoDB can't purge any old versions newer than that read view. HLL climbs, undo takes over the buffer pool, and snapshot reads walk long undo chains. Typical sources: a report running for hours in one transaction, a `mysql` session on a developer's laptop left after `BEGIN`, a connection leaked in the pool. Alerting catches this before users notice the slowdown.
::::

## 4. MVCC in PostgreSQL: versions live in the table

**Key idea:** no undo log; every `UPDATE` writes a new version into the table, the old one waits for VACUUM, and an old snapshot blocks VACUUM just as it blocks purge.

| Term | Meaning |
| --- | --- |
| **Tuple** | One version of a row, stored in the table |
| **`xmin`** / **`xmax`** | Transaction that created / deleted or replaced the tuple (0 if it's alive) |
| Visible when | `xmin` committed before the snapshot and `xmax` didn't |
| **Dead tuple** | An old version nobody needs; **VACUUM** (usually autovacuum) cleans it |

A RR transaction sits idle while another session updates 5,000 times: `VACUUM VERBOSE` reports 5,000 dead tuples "not yet removable". Find the culprit via `backend_xmin` in `pg_stat_activity`:

```sql
SELECT pid, state, now() - xact_start AS xact_age, backend_xmin, left(query, 40)
FROM pg_stat_activity
WHERE backend_xmin IS NOT NULL AND pid <> pg_backend_pid()
ORDER BY xact_start;
```

:::tradeoff[InnoDB's undo log or PostgreSQL's in-table versions]{level=senior}
| | InnoDB (undo log) | PostgreSQL (tuples in the table) |
| --- | --- | --- |
| Table | Only the latest version, no bloat from updates | Tables and indexes **bloat**, VACUUM must keep up |
| Reading old versions | Walks the undo chain, slow when HLL is large | Direct tuple read |
| Big rollback | **Expensive**: killing a transaction that ran for an hour can take about as long | Almost instant (just marked aborted) |

The shared enemy: **long-open transactions**. [Part 2](/en/posts/transaction-gay-hai-va-cach-tim) uses this to find and fix the four kinds of problem transaction.
:::

::::deep[pageinspect, VACUUM VERBOSE, freezing and HOT updates]
`backend_xmin` is the oldest snapshot a backend is holding. Look at two tuples of the same row directly with the `pageinspect` extension:

```sql
SELECT xmin, xmax, ctid, v FROM hot;      -- 832 | 0 | (0,1) | 0
BEGIN; UPDATE hot SET v = 1 WHERE id = 1; COMMIT;   -- transaction 833
SELECT lp, t_xmin, t_xmax, t_ctid FROM heap_page_items(get_raw_page('hot', 0));
--  lp | t_xmin | t_xmax | t_ctid
--   1 |    832 |    833 | (0,2)    <- old version, replaced by 833, points to the new one
--   2 |    833 |      0 | (0,2)    <- current version
```

`VACUUM VERBOSE` output while the old RR transaction is still open, after 5,000 updates:

```text
tuples: 0 removed, 5001 remain, 5000 are dead but not yet removable
```

- InnoDB rollback is expensive because every undo record has to be applied.
- Transaction ids are 32-bit, so PostgreSQL must "freeze" old tuples to avoid wraparound.
- Updates that don't touch indexed columns and fit in the page use **HOT updates** (no index changes), so a lower `fillfactor` helps update-heavy tables.
- Long-open transactions block purge (InnoDB) or VACUUM (PostgreSQL); part 2 covers the kinds you meet in production.
::::

## Exercises

### Exercise 1: Replay the isolation level scripts

**Task:** rebuild the dirty read, non-repeatable read and phantom read scenarios for each isolation level and observe the results, instead of memorizing the table.

::::deep[Solution to Exercise 1: driving two transactions from Java]
I extended it with lost update and write skew and ran it on both MySQL and PostgreSQL. The tricky part is driving two transactions in exact time order, and recognizing when a statement **blocks** without hanging the whole program. Each session gets a single-thread executor; each step submits a statement to it and waits at most 400 ms.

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

Each scenario runs four times, each time with two fresh connections set up with `setTransactionIsolation(...)` and `setAutoCommit(false)`. Set `innodb_lock_wait_timeout = 2` (MySQL) or `lock_timeout = '2s'` (PostgreSQL) so a blocked statement doesn't wait 50 seconds. The result is the table in section 1.

The most useful lesson is in the last two rows: lost update and write skew get through MySQL's RR. At SERIALIZABLE the two databases "say no" in two different ways (deadlock versus serialization error), so the code must retry the whole transaction.
::::

### Exercise 2: Alerting on HLL

**Task (my own addition):** when should you raise an alarm about history list length?

**Solution:** collect `trx_rseg_history_len` from `information_schema.innodb_metrics` every 15 seconds (Prometheus's mysqld_exporter has it). Set two alerts:

1. HLL stays several times above the system's normal baseline for 10 minutes.
2. The age of the oldest transaction in `innodb_trx` exceeds a threshold (say 5 minutes for OLTP).

Alert 2 usually fires first and points straight at the culprit. Alert 1 also catches many medium-sized transactions piling up.

## Remember

- [ ] Explain why InnoDB's REPEATABLE READ loses an update while PostgreSQL's raises an error.
- [ ] Know that SERIALIZABLE on MySQL and PostgreSQL says no in two different ways, and why both need a whole-transaction retry.
- [ ] Tell the redo log from the undo log, and which letter of ACID each one serves.
- [ ] Know when the read view is created at RR and at RC, and when a read skips the read view.
- [ ] Explain why a long-open read-only transaction slows down the whole database, and how to measure it.
- [ ] Compare InnoDB's undo log with PostgreSQL's in-table tuples: rollback, bloat, VACUUM.

## Useful phrases for interviews

- "The redo log is about durability; the undo log is about rollback and old versions for MVCC."
- "Write-ahead logging turns random page writes into a sequential append at commit time."
- "In InnoDB the read view is created at the first consistent read, not at BEGIN."
- "A plain SELECT reads the snapshot, but SELECT FOR UPDATE is a current read of the latest committed row."
- "A transaction left open holds back purge, so the history list grows and snapshot reads slow down."
- "In my test, one primary-key read went from under half a millisecond to about 27 milliseconds with twenty thousand unpurged versions."
- "PostgreSQL keeps old versions in the table itself, so the trade-off is bloat and VACUUM instead of undo chains."
- "On MySQL, SERIALIZABLE turns plain reads into shared locks; on PostgreSQL it's SSI, which aborts instead of blocking."
