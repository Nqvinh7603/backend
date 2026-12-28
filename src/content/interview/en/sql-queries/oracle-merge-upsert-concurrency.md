---
title: "What is `MERGE` for in Oracle? Are two `MERGE` requests at the same time safe?"
level: mid
access: pro
order: 740
subtopic: oracle
tags: [oracle, merge, upsert, race-condition]
posts: [database-phan-3, database-phan-2]
related: [sql-find-delete-duplicate-rows, primary-key-vs-unique-key, oracle-isolation-levels-ora-01555]
quiz:
  question: "Two requests `MERGE` the same `user_id`, which is not in the table yet. The column is `UNIQUE`. What happens?"
  options:
    - "Both see no row; one inserts it, the other gets ORA-00001"
    - "Oracle queues them, and the second one switches to the `UPDATE` branch"
    - "Both insert, and the table has two rows"
    - "They deadlock and both roll back"
  answer: 0
  why: "`MERGE` picks insert or update from the data committed when the statement starts. It cannot see the other request's uncommitted row, so both take the insert branch. `UNIQUE` stops the second one."
  wrong:
    - "That is how PostgreSQL's `INSERT … ON CONFLICT` works. Once `MERGE` is on the insert branch it does not switch."
    - "`UNIQUE` forbids it. The second statement waits for the first to commit, then fails."
    - "The second only waits for the first. There is no cycle, so no deadlock."
---

## Short answer

`MERGE` is an upsert in one statement: `UPDATE` when a row matches, `INSERT` when none does. Two requests can still both insert, so you need `UNIQUE` and a catch for ORA-00001.

| Step | Request A | Request B |
|---|---|---|
| 1 | No row yet, inserts | |
| 2 | | Cannot see A's row, inserts, waits |
| 3 | `COMMIT` | |
| 4 | | ORA-00001. Run again: takes `UPDATE` |

**3 points to say:**

1. One statement instead of "read, then insert or update".
2. The key column must be `UNIQUE`.
3. Catch the duplicate error, run once more.

## 1. Topping up a wallet with one `MERGE`

User 42 adds 50,000 to a wallet. If the wallet exists the amount goes onto its balance; if not, a new row starts at 50,000.

```sql
MERGE INTO wallet_balance b
USING (SELECT ? AS user_id, ? AS amount FROM dual) s
ON (b.user_id = s.user_id)
WHEN MATCHED THEN UPDATE SET b.balance = b.balance + s.amount
WHEN NOT MATCHED THEN INSERT (user_id, balance) VALUES (s.user_id, s.amount);
```

The `ON` condition must be in parentheses. A column used in `ON` can't be changed in the `UPDATE` branch (ORA-38104).

## 2. Catch ORA-00001 and run the `MERGE` again

`MERGE` only sees data committed when it starts. When two requests top up a wallet that doesn't exist yet, both take the `INSERT` branch and `UNIQUE` stops the later one. Spring turns that error into `DuplicateKeyException`:

```java
try {
    balances.add(userId, amount);
} catch (DuplicateKeyException e) {   // ORA-00001
    balances.add(userId, amount);     // the row exists now, so this takes UPDATE
}
```

In Oracle a failed statement only undoes itself, and the transaction can go on. In PostgreSQL the whole transaction is broken and must start over.

## 3. Two source rows with one key raise ORA-30926

An import table has two rows for the same `user_id`, and that wallet already exists. Two source rows match one target row, so `MERGE` fails with ORA-30926. If the wallet doesn't exist, both rows take the `INSERT` branch and you get ORA-00001, which a retry won't fix. Group the source first with `GROUP BY`, or keep the newest row with `ROW_NUMBER()`.

## Follow-up questions

- **How is PostgreSQL's `INSERT … ON CONFLICT` different?** `ON CONFLICT` relies on the unique index, so two requests at once still end with one row and no error. `MERGE` gives no such guarantee.
- **Only insert when missing?** Leave out `WHEN MATCHED`; `MERGE` needs just one of the two branches.
- **Trap:** A single statement only promises all or nothing. Another request can still get in between, and without `UNIQUE` one user ends up with two wallets.
