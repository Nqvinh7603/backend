---
title: "How does MVCC work in InnoDB and PostgreSQL, and when is a read view created?"
level: mid
access: pro
order: 140
subtopic: acid-isolation
tags: [mvcc, innodb, postgresql, vacuum]
posts: [transaction-ben-trong-mvcc-undo-log, transaction-isolation-locking]
related: [isolation-levels-read-anomalies, long-transaction-harm-idle-in-transaction, acid-transaction-properties]
quiz:
  question: "InnoDB, REPEATABLE READ: A runs `BEGIN` but no statement yet. B commits a change. Only then does A run a `SELECT`. What does A see, and why?"
  options:
    - "It does not see it, because the read view is created at `BEGIN`"
    - "It does not see it, because RR only shows data from before A started"
    - "It sees it, because the read view is only created at the first SELECT"
    - "It sees it, because under RR every SELECT creates a new read view"
  answer: 2
  why: "In InnoDB, `BEGIN` does not create a read view; it is created at the first SELECT and reused for the whole transaction. A new read view per statement is READ COMMITTED behavior, not REPEATABLE READ."
  wrong:
    - "A plain `BEGIN` creates no read view. To get one at once you need `START TRANSACTION WITH CONSISTENT SNAPSHOT`."
    - "RR's cut-off is the first read, not `BEGIN`. B committed before that point, so A sees it."
    - "Right result, wrong reason: under RR the first SELECT's read view lasts the whole transaction. One per SELECT is READ COMMITTED."
---

## Short answer

**MVCC** keeps **several versions** of a row so **readers don't block writers**. **InnoDB** keeps old versions in the **undo log**; **PostgreSQL** keeps them in the table itself until **VACUUM** cleans up.

```mermaid
flowchart TD
  S["Plain SELECT"] --> V["Read view<br/>RR: made at first SELECT"]
  V --> R["Latest row version<br/>DB_TRX_ID"]
  R -->|"not visible yet"| U["Follow undo chain<br/>via DB_ROLL_PTR"]
  U --> O["Visible older version"]
  F["FOR UPDATE, UPDATE"] -->|"current read"| R
```


**3 points to say:**

1. Reads use a snapshot and never wait for writers.
2. RR takes the snapshot at the first SELECT.
3. `FOR UPDATE` reads the latest version.

## 1. When is the snapshot taken?

Like taking a photo of a room: you look at the photo while others keep tidying, and nobody waits for anyone.

- **REPEATABLE READ**: taken at the **first SELECT** (not at `BEGIN`) and used for the whole transaction.
- **READ COMMITTED**: **each statement** takes a fresh one.

## 2. Why can one transaction read two values?

```sql
-- MySQL, REPEATABLE READ
SELECT balance FROM account WHERE id = 1;             -- 500 (snapshot)
SELECT balance FROM account WHERE id = 1 FOR UPDATE;  -- 300 (latest)
```

A plain SELECT reads the **snapshot**; `FOR UPDATE`, UPDATE and DELETE read the **latest committed version** and lock it.

## 3. How do InnoDB and PostgreSQL differ?

| | InnoDB | PostgreSQL |
|---|---|---|
| Old versions | Undo log | In the table |
| Cleanup | Purge | VACUUM |
| Risk | Undo growth | Table bloat, wraparound |

## Follow-up questions

- **How does a long transaction hurt MVCC?** It pins an old snapshot; nothing newer can be cleaned.
- **What is wraparound?** PostgreSQL runs out of 32-bit transaction ids and stops writes if VACUUM falls behind.
- **Trap:** "MVCC means no locks." Writes still lock rows; MVCC only spares readers from waiting.
