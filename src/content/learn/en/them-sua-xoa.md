---
title: Adding, changing, deleting
goal: Change data with INSERT, UPDATE and DELETE without touching the whole table by accident.
minutes: 14
---

You typed 5,000 đồng for a 50,000 đồng bowl of phở and want to correct it. The statement that does it is a single line. Leave out a small part at the end and it changes every expense in the table, and PostgreSQL will not ask whether you are sure.

## In plain words

Three statements change data:

- `INSERT` **adds** new rows.
- `UPDATE` **changes** existing rows.
- `DELETE` **removes** rows.

`UPDATE` and `DELETE` use `WHERE` exactly as `SELECT` does: every row where the condition is true is affected. `WHERE` is like the "To" field of a message. Here, leaving it empty means sending to everybody.

## Try it

Add two expenses in one statement, a bowl of phở and a cinema ticket:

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

`RETURNING` gives back the rows that were just changed, so you learn the new `id`, 15, without asking again. `INSERT 0 2` is the report: 2 rows added. The 0 in front is left over from very old versions of PostgreSQL, and you can ignore it.

Correct the price of the phở and delete the cinema ticket:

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

`UPDATE 1` and `DELETE 1` say that each statement touched 1 row. Make a habit of reading that number every time.

**The safe habit**: write a `SELECT` first, see that it shows exactly the rows you mean, then replace the beginning with `UPDATE` or `DELETE` and leave the `WHERE` alone.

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

Two rows shown before, two rows changed after. When the numbers agree, you are fine.

## Inside the machine

Here is what happened during that `UPDATE`:

1. Find the rows that satisfy `WHERE`. With no `WHERE`, every row does.
2. For each row, work out the right-hand side of `SET` from **that row's own old values**. That is why `amount + 5000` gives each row its own result.
3. Check the table's rules, such as `amount > 0`.
4. Write a **new version** of the row and mark the old one as expired.

PostgreSQL does not overwrite the old place. Somebody in the middle of reading still sees the old version and does not have to wait for you. `DELETE` works the same way: the row is marked as expired, and a background job called `VACUUM` later clears the space for reuse.

The old version stays around for a while, but no SQL statement brings it back. Once a statement is done, it is done. The way to change your mind before that point is in the Transactions lesson.

## Common mistakes

**Using `AND` to change two columns.** In `SET`, columns are separated by commas:

```sql fails
UPDATE expense
SET note = 'Phở gà' AND amount = 45000
WHERE id = 15;
```

```output
ERROR:  invalid input syntax for type boolean: "Phở gà"
```

`AND` joins two true-or-false conditions, so PostgreSQL tried to read `'Phở gà'` as true or false and could not. Write `SET note = 'Phở gà', amount = 45000`.

**Forgetting `WHERE`.** This runs quietly, without a word of warning:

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

`UPDATE 15`: the rent is now 50,000 đồng as well. The only way to the old numbers is restoring a backup. `DELETE FROM expense;` is just as bad: it removes every row. To change one particular row, filter by `id`, because `note = 'Phở bò'` may match several.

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
