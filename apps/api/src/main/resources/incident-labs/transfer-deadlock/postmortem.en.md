## Summary

On Friday 04/12 (12:40–13:18 UTC, dinner time in Vietnam) the new "Split evenly and settle" feature went to 100%. Its settlement worker runs every debt of a group in parallel, so a transfer A→B and a transfer B→A often arrive at the same moment. `TransferService` locked the source account and then the destination, so those two transactions locked the same two rows in opposite order. Postgres detected about 540 deadlocks a minute, aborted one side of each (SQLSTATE 40P01) and wallet-service answered 500 for about 3.7% of all transfers; roughly 1 in 6 settle-up groups ended half settled. The database, the connection pool and the JVM were healthy throughout.

## Timeline (UTC)

| Time | Event |
| --- | --- |
| 20/11 | Settlement worker gets a "retry 3 times on CannotAcquireLockException" patch; at 25% rollout it hides 2–5 deadlocks a day |
| 12:30 | Flag `group-settle-up` goes from 25% to 100% |
| 12:31–12:40 | First deadlocks: each one is a 500 from wallet-service, but the worker's retries still succeed, so no group fails yet |
| 12:41 | Dinner peak: settle-up reaches ~57 requests/s, deadlocks climb to ~540/min, 5xx to 3.7% |
| 12:47 | Alert TransferHighErrorRate (SEV2) fires at 3.7% |
| 12:50 | On-call acknowledges INC-2418 |
| 12:53 | App ruled out: CPU 41%, longest GC pause 14 ms, Hikari 9/20 active, 0 pending |
| 12:58 | Database load ruled out: CPU 27%, but 26 sessions waiting on Lock (all row locks, 0 relation locks, 0 seq scans on accounts) |
| 13:04 | `pg_stat_activity`: sessions block each other in pairs, all on `select ... from accounts where id = $1 for update` |
| 13:09 | Pattern found: each deadlock is two transfers of the same group in opposite directions |
| 13:18 | Kill switch: `group-settle-up` to 0% |
| 13:20 | Deadlocks back to 0 |
| 13:26 | Alert resolves |
| 05/12 | Fix deployed (lock accounts in id order); flag back to 100% on 06/12 with 0 deadlocks |

## Root cause

`TransferService.transfer` ran `findByIdForUpdate(from)` and then `findByIdForUpdate(to)`. The lock order therefore followed the direction of the money. With A→B and B→A in flight together:

1. T1 locks A, T2 locks B (each one round trip, a few ms);
2. T1 asks for B and waits for T2, T2 asks for A and waits for T1.

Neither can ever finish. After `deadlock_timeout` (1 s) Postgres walks the wait-for graph, finds the cycle and aborts one transaction. Every deadlock thus cost one 500 and a full second of lock wait (lock-wait p99 1.05 s, transfer p99 1.35 s). Before the launch, opposite transfers between the same two people at the same second were rare; settle-up made them the normal case, because it fires every pairwise debt of a group at once.

The worker's retries made it worse: they hid the early warnings for two weeks, and during the incident each retry went back into the same lock queue. A higher isolation level would not help (SERIALIZABLE takes the same row locks and adds 40001 failures); the pool, GC and the `accounts` indexes were fine.

## Fix

Lock rows in one global order, independent of the direction of the transfer, then work out which row is which:

```java
long firstId = Math.min(fromId, toId), secondId = Math.max(fromId, toId);
Account first = accounts.findByIdForUpdate(firstId).orElseThrow(() -> new AccountNotFoundException(firstId));
Account second = accounts.findByIdForUpdate(secondId).orElseThrow(() -> new AccountNotFoundException(secondId));
Account from = first.id() == fromId ? first : second;
Account to = first.id() == fromId ? second : first;
// balance check, two updates and the ledger row: unchanged, same transaction
```

Two transfers on the same pair now queue on the lower id instead of each holding what the other needs. Transfers on unrelated accounts still run in parallel. An equivalent fix is one statement, `select ... where id in (?, ?) order by id for update`.

Why not the quick fixes: retrying the victim only hides the deadlock and adds load; a service-wide lock (`synchronized`, a single advisory lock) serializes every transfer; dropping `for update` and relying on `update` brings back lost updates; splitting debit and credit into two transactions breaks atomicity.

## Prevention

- Code rule and test: any code path that locks more than one row of the same table locks them in id order (one helper `lockAccountsInOrder(ids...)`, used everywhere).
- Alert on `pg_stat_database.deadlocks > 0` per 5 minutes and on `log_lock_waits` lines; a deadlock is a bug to fix, not noise to retry.
- Retries on 40P01 / 40001 only around the whole transaction, with a metric for each retry, so that hiding becomes visible.
- Load test for features that create transfers in batches: generate opposite-direction pairs on purpose.
- Roll out features that change write patterns gradually (25% → 50% → 100%) with the deadlock metric as a gate.

## Interview: "Tell me about an incident you handled"

**Situation**: on a Friday evening our new group bill-split feature went to 100% and about 4% of wallet transfers started failing with "deadlock detected". **Task**: I was on call; stop the failures, then find why transfers that had worked for years deadlocked now. **Action**: I ruled out capacity first: app CPU, GC and the connection pool were normal, Postgres CPU was 27%. Postgres had 26 sessions waiting on row locks, in pairs, all on the same `select ... for update`. The deadlock reports showed two transfers of the same group in opposite directions: our service locked source then destination, so A→B and B→A locked the same rows in opposite order. We turned the feature flag off (deadlocks dropped to zero in two minutes), then shipped a fix that locks both accounts in id order, plus an alert on the deadlock counter. **Result**: the feature went back to 100% two days later with zero deadlocks; we also removed the silent retry that had hidden the problem for two weeks.

## What interviewers ask next

- *Why did Postgres take a whole second to resolve each deadlock?* It only runs the deadlock check after a waiter has slept `deadlock_timeout` (1 s by default), because checking is expensive and most waits end on their own.
- *Is retrying on deadlock wrong?* Retrying a whole transaction on 40P01 is a valid safety net, but here it was the only "fix": the cause stayed, every retry re-entered the queue and the logs stayed quiet.
- *What if you cannot know all rows up front?* Lock in a deterministic order what you can, use `NOWAIT` or `lock_timeout` plus a retry for the rest, or redesign so that one transaction touches one row (e.g. a ledger of insert-only entries with balances computed or updated asynchronously).
- *Would SERIALIZABLE or optimistic locking help?* SERIALIZABLE still takes `for update` row locks and adds serialization failures. Optimistic locking (a version column) avoids blocking but turns conflicts into retries, which is costly on hot accounts.
- *How do you find the order bug in a large code base?* Postgres' deadlock DETAIL with `log_lock_waits`, the queries of both processes, then search for every path that locks the same table twice.
