---
title: Transactions
goal: Turn several statements into one action that either finishes completely or never happened.
minutes: 17
---

You move 200,000 đồng from your cash wallet to your bank account. To the database that is two `UPDATE`s, one that subtracts and one that adds. The first has just finished when the power goes out. You turn the machine back on: the cash wallet is 200,000 short and the bank has received nothing.

You need to tell the database to treat these two as one action: either both take effect, or neither does.

## Group statements with BEGIN and COMMIT

Create two wallets, cash and bank, then move the money:

```sql run
CREATE TABLE wallet (
    id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name    text   NOT NULL UNIQUE,
    balance bigint NOT NULL CHECK (balance >= 0)
);
INSERT INTO wallet (name, balance)
VALUES ('Tiền mặt', 500000), ('Ngân hàng', 1000000);

BEGIN;
UPDATE wallet SET balance = balance - 200000 WHERE id = 1;
UPDATE wallet SET balance = balance + 200000 WHERE id = 2;
COMMIT;

SELECT * FROM wallet ORDER BY id;
```

```output
CREATE TABLE
INSERT 0 2
BEGIN
UPDATE 1
UPDATE 1
COMMIT
 id |   name    | balance
----+-----------+---------
  1 | Tiền mặt  |  300000
  2 | Ngân hàng | 1200000
```

The group of statements between `BEGIN` and `COMMIT` is called a transaction. `BEGIN` starts it and `COMMIT` saves its changes for good. Everything in between either happens completely or counts as never having run.

Without `BEGIN`, each statement is a transaction of its own and is committed as soon as it finishes. In the power cut above, the subtraction had already been saved and the addition had not run.

## Undo changes with ROLLBACK

Until you `COMMIT`, you can undo every change in the transaction with `ROLLBACK`. Here is an `UPDATE` where somebody forgot the `WHERE`:

```sql run
BEGIN;
UPDATE wallet SET balance = 0;
SELECT * FROM wallet ORDER BY id;
ROLLBACK;

SELECT * FROM wallet ORDER BY id;
```

```output
BEGIN
UPDATE 2
 id |   name    | balance
----+-----------+---------
  1 | Tiền mặt  |       0
  2 | Ngân hàng |       0

ROLLBACK
 id |   name    | balance
----+-----------+---------
  1 | Tiền mặt  |  300000
  2 | Ngân hàng | 1200000
```

After the `UPDATE` both wallets were at 0, and after `ROLLBACK` the old balances were back. That is why many people who have to fix important data by hand type `BEGIN` first, make the change, look at it with a `SELECT`, and only then `COMMIT`.

## One failed statement cancels the whole transaction

Now move 600,000 when the wallet holds only 300,000. I add first and subtract second on purpose:

```sql fails
BEGIN;
UPDATE wallet SET balance = balance + 600000 WHERE id = 2;
UPDATE wallet SET balance = balance - 600000 WHERE id = 1;
```

```output
ERROR:  new row for relation "wallet" violates check constraint "wallet_balance_check"
DETAIL:  Failing row contains (1, Tiền mặt, -300000).
```

The addition ran, the subtraction was refused because a balance may not go below zero. So did the bank receive 600,000? Try to read the table:

```sql fails
SELECT * FROM wallet;
```

```output
ERROR:  current transaction is aborted, commands ignored until end of transaction block
```

The `SELECT` is refused too. Once a statement in a transaction fails, PostgreSQL refuses everything after it until you end the transaction. Even if you type `COMMIT`, PostgreSQL does a `ROLLBACK`:

```sql run
COMMIT;
SELECT * FROM wallet ORDER BY id;
```

```output
ROLLBACK
 id |   name    | balance
----+-----------+---------
  1 | Tiền mặt  |  300000
  2 | Ngân hàng | 1200000
```

The 600,000 added to the bank was undone too, and the balances are as before.

## The write-ahead log keeps committed data after a power cut

A power cut wipes everything in memory (RAM). When the machine starts again, PostgreSQL still has to know which transactions were committed.

It keeps a journal on disk, called the write-ahead log (WAL). Every change goes into the journal first and into the data files afterwards, and `COMMIT` reports success only once the "committed" record is safely on disk. When the machine comes back, PostgreSQL reads the journal and redoes whatever was committed but had not reached the data files. A transaction without a "committed" record is dropped.

## UPDATE locks the row when two transactions change one wallet

The cash wallet holds 300,000. An and Bình both want to take 200,000, at the same moment. Each runs this in a transaction of their own:

```sql
UPDATE wallet SET balance = balance - 200000
WHERE id = 1 AND balance >= 200000;
```

An is slightly faster. From the moment An's `UPDATE` runs, row 1 is locked until An commits, and Bình's statement waits. When An commits, Bình's statement continues, and PostgreSQL checks the condition again on the new balance, 100,000. That is not enough, so Bình gets `UPDATE 0`: no row was changed.

A plain `SELECT` does not wait. Until An commits, readers still see the old balance.

Suppose the Java programs of An and Bình read the balance, did the maths themselves and ran `SET balance = 100000`. Both would read 300,000 and both would write 100,000. They take 400,000 and the wallet drops by 200,000. This bug is called a lost update. Just adding `BEGIN` and `COMMIT` does not help, because the number came from old data. Let the database subtract, as above.

An open transaction keeps its locks and others keep waiting, so keep transactions short. Do slow work, such as sending an email or waiting for a button press, before `BEGIN` or after `COMMIT`.

## Your turn

1. Open any exercise in [SQL practice](https://steelreed.com/en/practice/sql/) and paste in the part above that creates the two wallets, with one extra line, `COMMIT;`, right after it. The page sends your whole script at once, and without that line the `ROLLBACK` in step 3 would remove the table too.
2. Write a transaction that moves 100,000 đồng from the bank to cash, `COMMIT`, then `SELECT` both wallets.
3. Change `COMMIT` to `ROLLBACK` and run it again.

You have it right when both balances change in step 2, neither changes in step 3, and the total is always 1,500,000.

## Check yourself

::::deep[`COMMIT` reports success and one second later the power goes out. Is the transfer lost?]
No. `COMMIT` reports success only when the log is safely on disk. After a restart, PostgreSQL uses the log to rebuild that change.
::::

::::deep[Why does Bình get `UPDATE 0` and not an error?]
Bình's statement is valid; by the time its turn came, no row met the condition any more. The program has to read that number, say "not enough money", and add nothing on the other side.
::::

::::deep[You run just one UPDATE. Do you need `BEGIN`?]
It is not required, because a single statement is already a transaction. Use `BEGIN` when you want to look at the result before you `COMMIT`.
::::

## When an interviewer asks

:::interview[What is a transaction, and what does ACID mean?]{level=junior}
**A transaction is a group of statements treated as one action: all of it happens or none of it does. ACID names the four things it guarantees.**

Atomicity: all or nothing. Consistency: the data still obeys the rules you declared. Isolation: transactions running at the same time do not see each other's uncommitted changes. Durability: once committed, it stays, even through a power cut.
:::
