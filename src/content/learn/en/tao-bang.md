---
title: Creating tables
goal: Create a table with clear types and rules, so the database refuses bad data by itself.
minutes: 16
---

Your Java code already checks that a balance is never negative. Next month a phone app starts using the same data, and its author forgets the check. Now there is a wallet holding minus 200,000 đồng. A rule that lives in one program is unknown to every other program.

## In plain words

`CREATE TABLE` makes a new table. For each column you declare two things: its **data type** and its **constraints**, the rules a value has to follow.

A table is like a paper form with required boxes and boxes for numbers only. The clerk hands it back if you leave a required box empty. The database hands it back too, no matter who filled it in.

## Try it

Create a table of wallets, add two of them with `INSERT`, then look at the result. The names mean "cash" and "bank":

```sql run
CREATE TABLE wallet (
    id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name      text   NOT NULL UNIQUE,
    balance   bigint NOT NULL DEFAULT 0 CHECK (balance >= 0),
    opened_on date   NOT NULL
);

INSERT INTO wallet (name, balance, opened_on)
VALUES ('Tiền mặt', 500000, '2026-12-01');

INSERT INTO wallet (name, opened_on)
VALUES ('Ngân hàng', '2026-12-02');

SELECT * FROM wallet ORDER BY id;
```

```output
CREATE TABLE
INSERT 0 1
INSERT 0 1
 id |   name    | balance | opened_on
----+-----------+---------+------------
  1 | Tiền mặt  |  500000 | 2026-12-01
  2 | Ngân hàng |       0 | 2026-12-02
```

You never wrote an `id`, yet each row has one. The second wallet was given no `balance`, so it got 0.

| Part | Meaning |
| --- | --- |
| `bigint`, `text`, `date` | A large whole number, text, a date. There are also `boolean`, `numeric` (exact decimals) and `timestamptz` (a moment in time). |
| `PRIMARY KEY` | The value that identifies exactly one row. Never repeated, never empty. |
| `GENERATED ALWAYS AS IDENTITY` | PostgreSQL hands out increasing numbers itself. |
| `NOT NULL` | A value is required. NULL is the name for an empty cell. |
| `UNIQUE` | No other row may have the same value. |
| `DEFAULT 0` | Use 0 when no value is given. |
| `CHECK (…)` | A condition of your own. If it is false, the row is refused. |

Money is a `bigint` counting đồng: prices in đồng have no decimals, and whole numbers always add up exactly. `integer` stops at about 2.1 billion, and many houses cost more than that.

## Inside the machine

An `INSERT` passes a series of checkpoints:

1. Convert each value to the column's type. The text `abc` cannot become a `bigint`, so it stops there.
2. Fill in `DEFAULT` values and take the next number for `id`.
3. Check `NOT NULL` and `CHECK`.
4. Check for duplicates in `PRIMARY KEY` and `UNIQUE` columns. Each of these rules has its own index, so the table does not have to be searched row by row.

If anything fails, the whole statement is cancelled and the table stays as it was. Try adding a wallet whose name is taken:

```sql fails
INSERT INTO wallet (name, opened_on)
VALUES ('Tiền mặt', '2026-12-03');
```

```output
ERROR:  duplicate key value violates unique constraint "wallet_name_key"
DETAIL:  Key (name)=(Tiền mặt) already exists.
```

Now add a valid one ("savings") and look at its `id`:

```sql run
INSERT INTO wallet (name, opened_on)
VALUES ('Tiết kiệm', '2026-12-03');

SELECT id, name FROM wallet ORDER BY id;
```

```output
INSERT 0 1
 id |   name
----+-----------
  1 | Tiền mặt
  2 | Ngân hàng
  4 | Tiết kiệm
```

The new wallet is number 4, not 3. Number 3 was handed out at step 2 to the refused statement and is not taken back. If numbers had to be returned, everyone adding rows would have to wait for everyone else. So use `id` to identify a row, never to count rows.

Java has already checked the data, so why have rules here as well? Suppose two people create a wallet called "Travel" at the same moment. Both programs ask "is this name taken?", both hear "no", and both insert. Neither piece of Java is wrong. Only the place that every write passes through can see both.

## Common mistakes

**Forgetting `NOT NULL` or `CHECK`.** A column with no rules is allowed to be empty. With a rule, bad data is stopped at once:

```sql fails
INSERT INTO wallet (name, balance, opened_on)
VALUES ('Ví điện tử', -200000, '2026-12-04');
```

```output
ERROR:  new row for relation "wallet" violates check constraint "wallet_balance_check"
DETAIL:  Failing row contains (5, Ví điện tử, -200000, 2026-12-04).
```

`wallet_balance_check` is the name PostgreSQL gave to the rule on `balance`. The name tells you which rule was broken.

**Storing money as `real`.** `real` is an approximate number like `double` in Java, but it keeps even fewer digits:

```sql run
SELECT CAST(20000001 AS real) AS balance;
```

```output
 balance
---------
   2e+07
```

`CAST` changes the type of a value. `2e+07` is 20,000,000: one đồng has vanished, and nothing reported an error. Use `bigint` for money, or `numeric` when there are decimals.

## Your turn

Add a product category to the shop. That table uses `integer` and does not hand out numbers, so you write the `id` yourself.

## Check yourself

::::deep[You want to renumber `id` to 1, 2, 3 so there are no gaps. Why is that a bad idea?]
Other places use `id` to point at this row. Change it and everything holding the old number points at the wrong thing. Gaps do no harm.
::::

::::deep[What happens when an INSERT breaks the rule on the very last column?]
The whole statement is cancelled and no row is added. You never see a row with only half its columns.
::::

::::deep[With `UNIQUE` in the database, should Java still check for duplicate names?]
Yes, so you can tell the user in friendly words before writing. But `UNIQUE` is the final checkpoint, because it also sees writes that happen at the same moment.
::::

## When an interviewer asks

:::interview[If Java already validates the data, why do you still need constraints in the database?]{level=junior}
**The database is the only place every write goes through.**

Data also comes from other apps and from people typing SQL to fix things by hand. Two requests running at once can both pass the check in Java and then both write the same value; only `UNIQUE` stops that. Validate in Java for clear messages, and use constraints so bad data cannot get in.
:::
