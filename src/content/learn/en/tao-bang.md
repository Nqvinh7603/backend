---
title: Creating tables
goal: Create a table with clear types and rules, so the database refuses bad data by itself.
minutes: 16
---

Your Java code refuses negative balances. Next month a phone app starts using the same data, its author forgets the check, and a wallet holding minus 200,000 đồng shows up in the table. A check written inside one program has no effect on another.

For every program to follow a rule, the rule has to sit where every write passes through, which is in the table itself.

## Declare data types and constraints in CREATE TABLE

`CREATE TABLE` makes a new table. Here is one for wallets, followed by two `INSERT`s that add wallets called "cash" and "bank":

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

Every column declares a data type, then its constraints, the rules a value has to follow. PostgreSQL refuses to write a row that breaks one, whichever program sent the statement.

The type of `id` is `bigint`, a large whole number. `GENERATED ALWAYS AS IDENTITY` tells PostgreSQL to generate increasing numbers, which is why each wallet has an `id` you never wrote. `PRIMARY KEY` makes the column the primary key: the value that identifies exactly one row, never repeated and never empty.

`name` is `text`. `NOT NULL` means a value is required, NULL being how SQL marks a cell with no value. `UNIQUE` means no other wallet may have the same name.

`balance` has `DEFAULT 0`, so the bank wallet, which was given no balance, got 0. `CHECK (balance >= 0)` is a condition of your own, and a row that fails it is refused. Last, `opened_on` is a `date`.

You will also meet `boolean` for true and false, `numeric` for exact decimals, and `timestamptz` for a moment with both a date and a time.

## Use bigint or numeric for money, avoid real

The money above is a `bigint` that counts đồng. Amounts in đồng have no decimals, and whole numbers always add up exactly. The smaller whole-number type, `integer`, stops at about 2.1 billion, and a house can cost more than that.

`real` is a type with a decimal part. Try converting 20,000,001 đồng to it; `CAST` changes the type of a value:

```sql run
SELECT CAST(20000001 AS real) AS balance;
```

```output
 balance
---------
   2e+07
```

`2e+07` is 20,000,000. One đồng is lost and no error is reported. `real` keeps only approximate numbers, like `double` in Java but with even fewer digits. For money with decimals, use `numeric`.

## UNIQUE refuses a duplicate name and leaves a gap in id

The table already has "Tiền mặt". Add another one with that name:

```sql fails
INSERT INTO wallet (name, opened_on)
VALUES ('Tiền mặt', '2026-12-03');
```

```output
ERROR:  duplicate key value violates unique constraint "wallet_name_key"
DETAIL:  Key (name)=(Tiền mặt) already exists.
```

PostgreSQL refuses it because the name already exists. Now add a valid wallet, "savings", and look at the `id` column:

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

The new wallet is number 4, and there is no number 3 in the table. To see why, look at what PostgreSQL does when an `INSERT` arrives:

1. Convert each value to the column's type. The text `abc` cannot become a `bigint`, so it would stop here.
2. Fill in `DEFAULT` values and take the next number for `id`.
3. Check `NOT NULL` and `CHECK`.
4. Check for duplicates in `PRIMARY KEY` and `UNIQUE` columns. Each of these constraints has an index, extra data that makes a value quick to find, so the table is not searched row by row.

The duplicate took number 3 at step 2 and was only stopped at step 4. The table is unchanged, but PostgreSQL does not take back a number it has given out. If it did, statements that are adding rows would have to wait for each other. So do not use `id` to work out how many wallets there are.

## CHECK refuses a negative balance from any program

Now the phone app from the start of the lesson sends its negative wallet:

```sql fails
INSERT INTO wallet (name, balance, opened_on)
VALUES ('Ví điện tử', -200000, '2026-12-04');
```

```output
ERROR:  new row for relation "wallet" violates check constraint "wallet_balance_check"
DETAIL:  Failing row contains (5, Ví điện tử, -200000, 2026-12-04).
```

`wallet_balance_check` is the name PostgreSQL gave to the `CHECK` constraint on `balance`, so the message tells you which rule was broken. Without the `CHECK`, this wallet would have been written with no error. In the same way, a column without `NOT NULL` may be left empty.

Java should still check first, so the user gets a clear message, but a check in Java alone is not enough. Say Lan and An both create a wallet called "Travel" at the same moment: both programs ask the database whether the name exists, both are told it does not, and both insert. The Java code is not wrong on either side. Only the `UNIQUE` constraint in the table can detect that the second write is a duplicate.

## Your turn

Add a product category to the shop. That table uses `integer` and does not generate numbers, so you write the `id` yourself.

## Check yourself

::::deep[You want to renumber `id` to 1, 2, 3 so there are no gaps. Why is that a bad idea?]
Other tables and programs use `id` to point at this row. Change it and everything holding the old number points at the wrong row. Gaps do no harm.
::::

::::deep[What happens when an INSERT breaks the rule on the very last column?]
The whole statement is cancelled and no row is added. You never see a row with only half its columns.
::::

::::deep[An INSERT sets `balance` to NULL explicitly. Does `DEFAULT 0` save it?]
No, the statement is refused. `DEFAULT` is used only when you leave the column out, and here you said outright that it should be empty.
::::

## When an interviewer asks

:::interview[If Java already validates the data, why do you still need constraints in the database?]{level=junior}
**The database is the only place every write goes through.**

Data also comes from other apps and from people typing SQL to fix things by hand. Two requests running at once can both pass the check in Java and then both write the same value; only `UNIQUE` stops that. Validate in Java for clear messages, and use constraints so bad data cannot get in.
:::
