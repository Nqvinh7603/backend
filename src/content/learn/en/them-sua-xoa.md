---
title: Adding, changing, deleting
goal: Change data with INSERT, UPDATE and DELETE without touching the whole table by accident.
minutes: 14
---

This morning's phở cost 50,000 đồng, but you dropped a zero and typed 5,000. Fixing it takes one statement. Leave the tail off that statement, though, and every expense in the table changes, and PostgreSQL will not ask whether you are sure.

## Put in, correct, take out

First record that mistyped phở, along with a cinema ticket. One `INSERT` can add several rows:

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

`RETURNING` gives back the rows just added, so you know at once that the phở is number 15. `INSERT 0 2` reports that 2 rows were added. The 0 in front is left over from very old versions of PostgreSQL, and you can ignore it.

Now correct the price with `UPDATE`, and take out the cinema ticket with `DELETE`, since you never went:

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

`WHERE` works exactly as it does in `SELECT`: any row that meets the condition is affected. It is like the "To" field of a message, except that leaving this one empty sends the message to everybody.

`UPDATE 1` and `DELETE 1` are the number of rows changed. You meant to change one row and the machine says 1, so they agree.

To change two columns at once, separate them with a comma. Many people write `AND` by reflex:

```sql fails
UPDATE expense
SET note = 'Phở gà' AND amount = 45000
WHERE id = 15;
```

```output
ERROR:  invalid input syntax for type boolean: "Phở gà"
```

`AND` joins two true-or-false conditions, so PostgreSQL tried to read `'Phở gà'` as true or false and gave up. `SET note = 'Phở gà', amount = 45000` is what it wants.

## Look before you change

The cinema put its prices up, and you want to add 5,000 đồng to every entertainment expense (category 4). This touches several rows, so run a `SELECT` with that very `WHERE` first and see whether they are the rows you mean. Then replace the beginning with `UPDATE`:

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

Two rows were shown before the change, and the machine reports 2 after it.

Each row got its own number, because the right-hand side of `SET` is worked out from that row's own old value: 95,000 became 100,000 and 250,000 became 255,000. The table's rules, such as `amount > 0`, are checked after the calculation and before anything is written.

## Forgetting WHERE

Here is the statement from the start of the lesson, without its tail:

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

`UPDATE 15`. The rent is now 50,000 đồng too, and there was no warning, because to the machine this is a perfectly valid statement. `DELETE FROM expense;` is just as quiet: it empties the table.

When you mean one row, filter by `id`. You have had two bowls of beef phở this month, and `note = 'Phở bò'` would change both.

Can you get them back? Physically they stay on disk for a while. PostgreSQL does not overwrite the old place; it writes a new version of the row and marks the old one as expired. Anybody in the middle of reading carries on with the old version and does not have to wait for you. `DELETE` only marks rows as expired too. A background job called `VACUUM` clears expired versions later so the space can be reused.

But no SQL statement brings an old version back. Once a statement is done, restoring a backup is the only way. To be able to change your mind before it is "done", you need a transaction, which comes a few lessons from now.

## Your turn

Take 10% off the price of the shop's accessories and nothing else. Run a `SELECT` with your `WHERE` before writing the `UPDATE`. The practice page rebuilds its sample data on every run, so experiment freely.

## Check yourself

::::deep[You run an UPDATE and get `UPDATE 0`. What does it mean?]
The statement was valid but no row satisfied `WHERE`, so nothing changed. PostgreSQL does not treat that as an error; you have to notice it.
::::

::::deep[What if you run `UPDATE expense SET amount = amount + 5000 WHERE id = 15;` twice? And `SET amount = 50000` twice?]
The first adds 5,000 on every run, so the expense grows by 10,000. The second gives 50,000 however often it runs. If you are not sure whether a statement already ran, `SELECT` first.
::::

::::deep[Why run a `SELECT` with the same `WHERE` before a `DELETE`?]
A `SELECT` only reads, so a mistake costs nothing. It shows you exactly which rows are about to disappear, and how many.
::::

## When an interviewer asks

:::interview[How do you avoid updating a whole table by accident on a real database?]{level=junior}
**Run a SELECT with the same WHERE first, count the rows, then run the UPDATE inside a transaction.**

A transaction (it has its own lesson later) lets you take a change back before confirming it: if the reported row count is not the one you expected, `ROLLBACK` undoes the change. Filter by primary key when you mean one row. In a careful team, somebody else also reads such a statement before it runs.
:::
