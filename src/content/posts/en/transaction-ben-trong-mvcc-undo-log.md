---
title: "Transactions from the inside: WAL, MVCC and the undo log"
description: "A job opens a transaction and waits 40 minutes on an API while the database keeps 20,000 old versions of one row for it. From finding that job to undo logs, read views, VACUUM, and why MySQL's REPEATABLE READ can still lose money."
date: 2026-11-18
area: database
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [mvcc, undo-log, history-list-length, wal, isolation-level, vacuum]
---

> **Transactions and locking in depth** series: **1. Transactions from the inside** · [2. Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim) · [3. Locks in InnoDB](/en/posts/innodb-lock-va-data-locks) · [4. Optimistic, pessimistic and the booking lab](/en/posts/optimistic-va-pessimistic-locking)

:::summary
A database keeps old versions of each row so that anyone still reading sees consistent data. While a transaction stays open, those versions can't be cleaned up; MySQL piles them into the undo log, PostgreSQL leaves them in the table itself. Reading an old version and writing over the new one loses data, and MySQL's REPEATABLE READ doesn't stop you.
:::

::::sheet
### Isolation levels in MySQL and PostgreSQL
Each database implements isolation levels its own way. Running them on MySQL 8.4 and PostgreSQL 16 shows three differences.

| Difference | MySQL InnoDB | PostgreSQL |
| --- | --- | --- |
| READ UNCOMMITTED | Has dirty reads | Behaves like READ COMMITTED |
| Lost update at REPEATABLE READ | Not stopped, 50 lost | Raises an error so you retry |
| SERIALIZABLE | Locks rows it reads, deadlocks easily | SSI aborts one side |

### Write-ahead logging and the redo log
At commit, InnoDB appends to the **redo log** and calls fsync; data pages are written later. After a crash it replays the redo log and uses the undo log to remove uncommitted work.

```mermaid
flowchart TD
  A["UPDATE"] --> B["Change page in buffer pool"]
  B --> C["Write redo to log buffer"]
  C --> D["COMMIT: fsync redo log"]
  D --> E["Return OK"]
  B -.-> F["Dirty page flushed later"]
```

### MVCC in InnoDB
The row in the table is always the newest version, and old versions are rebuilt from the **undo log**. The **read view** decides which version a read sees.

- Hidden column `DB_TRX_ID` records the changing transaction, `DB_ROLL_PTR` points into undo
- REPEATABLE READ creates the read view at the first read
- READ COMMITTED creates a new read view per statement
- `FOR UPDATE` and `UPDATE` always read the newest version (current read)

### Long-open transactions raise the history list length
A long-open transaction, even a read-only one, stops InnoDB from purging old versions in every table. The **history list length** (HLL) counts those waiting.

| Moment | HLL | One read |
| --- | --- | --- |
| Before the test | 46 | 0.43 ms |
| After 20,000 updates, job not committed | 20,001 | 26.8 ms |
| Job has committed | 0 | |

### Where InnoDB and PostgreSQL keep old versions
PostgreSQL has no undo log. An `UPDATE` writes a new version into the table, and the old one becomes a dead tuple until VACUUM.

| | InnoDB | PostgreSQL |
| --- | --- | --- |
| Old versions live in | Undo log | The table itself |
| Large rollback | Very slow | Almost instant |
| Cleaning old versions | Purge | VACUUM, table can bloat |

### Remember
- With SERIALIZABLE, code must be able to retry the whole transaction.
- A long-open transaction stops both databases from cleaning up old versions.
### Interview points
- How do redo and undo logs differ? → Redo replays committed work; undo removes uncommitted work and rebuilds old versions.
- What if HLL keeps rising? → Find the oldest transaction in `innodb_trx` and end it.
- What does SERIALIZABLE on PostgreSQL need? → A retry loop for error `40001`.
### Common mistakes
- Trusting InnoDB's REPEATABLE READ to stop lost updates.
- Computing from a plain `SELECT` and writing back, instead of using `FOR UPDATE`.
- Forgetting to commit after `BEGIN` on a dev machine, or leaking a connection.
::::

A reporting job opens a transaction, reads one row from the table `hot`, then calls an external API and waits 40 minutes. Meanwhile the other services carry on as usual and update that very row 20,000 times. When the job comes back and reads the row again, still by primary key, the statement takes 26.8 ms. The first time it took 0.43 ms.

Nobody changed the query, and the table didn't grow. What grew is the number of old versions MySQL has to keep because of that job. Services reading the latest version are still fast, around 0.2 ms, but the old versions share memory with the real data and can't be cleaned up yet. Leave it long enough and the whole database slows down with it.

## Find the oldest open transaction in MySQL and PostgreSQL

When a database gets slower and slower with no new queries, I look for the oldest open transaction first:

```java
// MySQL: HLL and the oldest transaction
String hll = """
    SELECT count FROM information_schema.innodb_metrics
    WHERE name = 'trx_rseg_history_len'""";              // 20001 while A is open, 0 after commit
String oldestMy = """
    SELECT trx_id, trx_started, TIMESTAMPDIFF(SECOND, trx_started, NOW()) AS age_s
    FROM information_schema.innodb_trx ORDER BY trx_started LIMIT 1""";

// PostgreSQL: who holds an old snapshot
String oldestPg = """
    SELECT pid, state, now() - xact_start AS xact_age, backend_xmin
    FROM pg_stat_activity
    WHERE backend_xmin IS NOT NULL AND pid <> pg_backend_pid()
    ORDER BY xact_start LIMIT 1""";
// VACUUM VERBOSE at that moment: "5000 are dead but not yet removable"
```

The first number is the history list length (HLL), how many old versions are waiting to be cleaned up. It was 46 before the experiment, 20,001 while the job (transaction A in the comments) was waiting, and back to 0 a few seconds after it committed. For this job the fix is to call the API first and open the transaction afterwards. [Part 2](https://steelreed.com/en/posts/transaction-gay-hai-va-cach-tim/) covers other kinds of long-open transaction.

## Keep old row versions in the undo log (MVCC)

When you `UPDATE`, InnoDB changes the row in place, so the table always holds the latest version. How to get back to the previous one is written to the undo log, much like Ctrl+Z, and each version points to the one before it.

```mermaid
flowchart LR
  R["Clustered index: v4 (trx 104)"] -->|"roll ptr"| U3["undo: back to v3"]
  U3 -->|"roll ptr"| U2["undo: back to v2"]
  U2 -->|"roll ptr"| U1["undo: back to v1"]
  V["Old read view"] -.-> U1
```

At its first read, the job received a read view, a marker that says "only see what was committed up to now". When it reads again it meets the latest version, sees that it was created after the marker, and follows the pointer to the previous one. It has to do that 20,000 times to reach the version it is allowed to see, and that's where the 26 ms went. Keeping several versions so that readers and writers don't wait for each other is called MVCC.

The undo log is also what a rollback uses. So if you kill a transaction that has been changing data for an hour, don't expect it to end at once. MySQL has to undo every change, and that may take about another hour.

PostgreSQL does it differently. An `UPDATE` writes a new version into the table itself, and the old one stays there until `VACUUM` cleans it up. That makes rollback nearly instant. In exchange, tables and indexes swell under heavy updates, and while a transaction holds an old snapshot, `VACUUM` can run as often as it likes without removing anything, as in the "not yet removable" line above.

## Avoid lost updates at MySQL's REPEATABLE READ

A wallet holds 100. Two requests add money at the same time, one 50 and the other 10. Both run at REPEATABLE READ, both read 100 and compute in code, and the one adding 10 writes last. On MySQL the result is 110: 50 is gone and no error appears. This is called a lost update. On PostgreSQL the one that writes second gets `could not serialize access due to concurrent update` and has to run again.

MySQL doesn't detect this because two kinds of statement look at the data differently. A plain `SELECT` goes through the read view. `UPDATE` and `SELECT ... FOR UPDATE` ignore the read view and always work on the latest version. Writing 110 over the latest version is perfectly legal; InnoDB has no idea the number was computed from an old one.

So don't take a number you are about to write back from a plain `SELECT`. `SET balance = balance + 10` is the simplest answer. If you must compute in code, read with `FOR UPDATE`. SERIALIZABLE also prevents it, but then you have to write a loop that retries the whole transaction, because MySQL will report a deadlock and PostgreSQL an error `40001`.

One detail is easy to misremember: the read view is created by the first read, and `BEGIN` creates nothing. At READ COMMITTED every statement gets a new read view. The other levels are covered in [isolation levels and locking](https://steelreed.com/en/posts/transaction-isolation-locking/).

## Recover committed data with the redo log (WAL)

There is one more log, often confused with undo. At commit time the database hasn't yet written the changed row to its proper place in the data file, because scattered writes like that are slow. It appends a description of the change to the redo log, waits for the disk to confirm, and answers "done". PostgreSQL calls this log the WAL.

After a power cut, the database replays the redo log to recover what was committed, then uses the undo log to remove what wasn't. PostgreSQL skips the second step: rows from the unfinished transaction stay where they are and are treated as if they didn't exist. If an interviewer asks how the two logs differ, this power-cut example is enough.

## Exercises

### Exercise 1: SELECT and SELECT FOR UPDATE return different values

In a REPEATABLE READ transaction on MySQL, an AI writes: `SELECT balance` (100), a 2-second call to an exchange-rate API, `SELECT balance ... FOR UPDATE` (150), then `UPDATE ... SET balance = 100 + 10`. It explains that "REPEATABLE READ guarantees repeatable reads, so it's fine". What is wrong?

::::deep[Solution to Exercise 1]
The first statement reads through the read view, the second reads the latest version. Between them someone added 50 and committed. The code calculates from 100, overwrites the balance with 110, and 50 is lost.

Call the exchange-rate API before opening the transaction, then use `SET balance = balance + 10`, or read with `FOR UPDATE` from the very first statement.
::::

### Exercise 2: Set up alerts for long-open transactions

You want to know about something like the opening story before users complain. Which numbers do you watch, where do you set the thresholds, and which alert will fire first?

::::deep[Solution to Exercise 2]
Set up two. The first is the age of the oldest transaction in `innodb_trx`, alerting past 5 minutes. The second is `trx_rseg_history_len`, alerting when it stays several times above its normal level for 10 minutes.

The first usually fires earlier and shows which transaction is responsible. The second catches the case where nobody stays open very long but many medium-length transactions follow one another. No single HLL threshold fits every system, so watch your own baseline for a few days before choosing one. Give jobs that are meant to run long their own database user so you can exclude them.
::::

## Useful phrases for interviews

- "The redo log is about durability; the undo log is about rollback and old versions for MVCC."
- "Write-ahead logging turns random page writes into a sequential append at commit time."
- "In InnoDB the read view is created at the first consistent read, not at BEGIN."
- "A plain SELECT reads the snapshot, but SELECT FOR UPDATE is a current read of the latest committed row."
- "A transaction left open holds back purge, so the history list grows and snapshot reads slow down."
- "In my test, one primary-key read went from under half a millisecond to about 27 milliseconds with twenty thousand unpurged versions."
- "PostgreSQL keeps old versions in the table itself, so the trade-off is bloat and VACUUM instead of undo chains."
- "On MySQL, SERIALIZABLE turns plain reads into shared locks; on PostgreSQL it's SSI, which aborts instead of blocking."
