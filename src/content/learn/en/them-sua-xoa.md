---
title: Adding, changing, deleting
goal: Change data with INSERT, UPDATE and DELETE without touching the whole table by accident.
minutes: 14
---

This morning's phở cost 50,000 đồng, but you dropped a zero and typed 5,000. Fixing it takes one statement. If you leave the `WHERE` part off the end of that statement, though, every expense in the table changes, and PostgreSQL will not ask whether you are sure.

## Add, change and delete rows with INSERT, UPDATE, DELETE

First add that mistyped expense, along with a cinema ticket. One `INSERT` can add several rows:

```sql run
INSERT INTO expense (category_id, spent_on, note, amount)
VALUES (1, '2026-12-23', 'Phở bò', 5000),
       (4, '2026-12-23', 'Vé xem phim', 95000)
RETURNING id, note, amount;
```

```output
 id |    note     | amount
----+-------------+--------
 15 | Phở bò      |   5000
 16 | Vé xem phim |  95000

INSERT 0 2
```

`RETURNING` gives back the rows just added, so you know at once that the phở has `id` 15. `INSERT 0 2` reports that 2 rows were added. The 0 in front is left over from very old versions of PostgreSQL, and you can ignore it.

Now correct the price with `UPDATE`, and remove the cinema ticket with `DELETE`, since you never went:

```sql run
UPDATE expense
SET amount = 50000
WHERE id = 15
RETURNING id, note, amount;

DELETE FROM expense
WHERE id = 16;
```

```output
 id |  note  | amount
----+--------+--------
 15 | Phở bò |  50000

UPDATE 1
DELETE 1
```

`WHERE` works exactly as it does in `SELECT`: only the rows that meet the condition are changed or deleted. Without a `WHERE`, the statement applies to every row in the table.

`UPDATE 1` and `DELETE 1` give the number of rows changed and deleted. You meant to change one row and PostgreSQL reports 1, so that is right.

To change two columns at once, separate them with a comma. Many people write `AND` by mistake:

```sql fails
UPDATE expense
SET note = 'Phở gà' AND amount = 45000
WHERE id = 15;
```

```output
ERROR:  invalid input syntax for type boolean: "Phở gà"
```

`AND` joins two true-or-false conditions, so PostgreSQL tried to convert `'Phở gà'` to true or false and reported an error. Write `SET note = 'Phở gà', amount = 45000` instead.

## Run a SELECT with the same WHERE before an UPDATE

The cinema put its prices up, and you want to add 5,000 đồng to every entertainment expense (category 4). This changes several rows, so run a `SELECT` with that same `WHERE` condition first and see whether they are the rows you mean. Then keep the `WHERE` and write the `UPDATE`:

```sql run
SELECT id, note, amount FROM expense WHERE category_id = 4 ORDER BY id;
UPDATE expense SET amount = amount + 5000 WHERE category_id = 4;
SELECT id, note, amount FROM expense WHERE category_id = 4 ORDER BY id;
```

```output
 id |    note     | amount
----+-------------+--------
  5 | Vé xem phim |  95000
 12 | Hát karaoke | 250000

UPDATE 2
 id |    note     | amount
----+-------------+--------
  5 | Vé xem phim | 100000
 12 | Hát karaoke | 255000
```

The `SELECT` before the change showed two rows, and `UPDATE 2` confirms that exactly two were changed.

Each row got its own number, because the right-hand side of `SET` is worked out from that row's own old value: 95,000 became 100,000 and 250,000 became 255,000. The table's constraints, such as `amount > 0`, are checked after the calculation and before anything is written.

## Forgetting WHERE makes UPDATE change the whole table

Here is the price correction from the start of the lesson without its `WHERE`:

```sql run
UPDATE expense SET amount = 50000;

SELECT id, note, amount FROM expense ORDER BY id LIMIT 3;
```

```output
UPDATE 15
 id |        note         | amount
----+---------------------+--------
  1 | Tiền phòng tháng 12 |  50000
  2 | Đổ xăng             |  50000
  3 | Phở bò              |  50000
```

`UPDATE 15` means that all 15 rows were changed. The rent is now 50,000 đồng too. PostgreSQL gave no warning, because this is a perfectly valid statement. `DELETE FROM expense;` is the same: it deletes every row in the table.

When you mean one row, filter by `id`. You have had two bowls of beef phở this month, so `note = 'Phở bò'` would change both rows.

The old numbers do stay on disk for a while. PostgreSQL does not overwrite the old place; it writes a new version of the row and marks the old one as expired. A statement that is in the middle of reading carries on with the old version and does not have to wait for your change. `DELETE` only marks rows as expired too. A background job called `VACUUM` clears expired versions later so the space can be reused.

But no SQL statement brings an old version back. Once the `UPDATE` has finished, restoring a backup is the only way. To be able to cancel a change before it is saved for good, you need a transaction, which comes a few lessons from now.

## Your turn

Take 10% off the price of the shop's accessories and nothing else. Run a `SELECT` with your `WHERE` before writing the `UPDATE`. The practice page rebuilds its sample data on every run, so experiment freely.

## Check yourself

::::deep[You run an UPDATE and get `UPDATE 0`. What does it mean?]
The statement was valid but no row satisfied `WHERE`, so nothing changed. PostgreSQL does not treat that as an error; you have to notice it.
::::

::::deep[What if you run `UPDATE expense SET amount = amount + 5000 WHERE id = 15;` twice? And `SET amount = 50000` twice?]
The first adds 5,000 on every run, so the expense grows by 10,000. The second gives 50,000 however often it runs. If you are not sure whether a statement already ran, use `SELECT` to see the current value.
::::

::::deep[Why run a `SELECT` with the same `WHERE` before a `DELETE`?]
A `SELECT` only reads, so a mistake costs nothing. It shows you exactly which rows are about to disappear, and how many.
::::

## When an interviewer asks

:::interview[How do you avoid updating a whole table by accident on a real database?]{level=junior}
**Run a SELECT with the same WHERE first, count the rows, then run the UPDATE inside a transaction.**

A transaction (it has its own lesson later) lets you cancel a change before it is saved for good: if the row count PostgreSQL reports is not the one you counted, run `ROLLBACK` to undo it. Filter by primary key when you mean one row. In many companies, somebody else also reads such a statement before it runs.
:::
