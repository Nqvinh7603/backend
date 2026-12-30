---
title: Transactions
goal: Turn several statements into one action that either finishes completely or never happened.
minutes: 17
---

You move 200,000 đồng from your cash wallet to your bank account. To the database that is two `UPDATE`s, one that subtracts and one that adds. The first has just finished when the power goes out: the cash wallet is 200,000 short and the bank has received nothing.

## Group statements with BEGIN and COMMIT

**The statements between `BEGIN` and `COMMIT` are one transaction: either all of them happen, or they count as never having run.**

The two wallets below are cash and bank:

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

`BEGIN` starts the transaction and `COMMIT` saves its changes for good.

Without `BEGIN`, each statement is a transaction of its own and is committed as soon as it finishes. In the power cut above, the subtraction had already been saved and the addition had not run.

## Undo changes with ROLLBACK

**Until you `COMMIT`, `ROLLBACK` undoes every change in the transaction.**

Here is an `UPDATE` where somebody forgot the `WHERE`:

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

Many people who have to fix important data by hand work in this order:

1. Type `BEGIN`.
2. Make the change, then check it with a `SELECT`.
3. `COMMIT` only when it looks right.

## One failed statement cancels the whole transaction

**Once a statement fails, PostgreSQL refuses everything after it until the transaction ends, and even `COMMIT` becomes a `ROLLBACK`.**

Move 600,000 when the wallet holds only 300,000. I add first and subtract second on purpose:

```sql fails
BEGIN;
UPDATE wallet SET balance = balance + 600000 WHERE id = 2;
UPDATE wallet SET balance = balance - 600000 WHERE id = 1;
```

```output
ERROR:  new row for relation "wallet" violates check constraint "wallet_balance_check"
DETAIL:  Failing row contains (1, Tiền mặt, -300000).
```

The addition ran, and the subtraction was refused because a balance may not go below zero. Try to read the table, and the `SELECT` is refused too:

```sql fails
SELECT * FROM wallet;
```

```output
ERROR:  current transaction is aborted, commands ignored until end of transaction block
```

End the transaction and look again. The 600,000 added to the bank was undone too:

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

## The write-ahead log keeps committed data after a power cut

**PostgreSQL writes every change to a journal on disk first, so a committed transaction is still there after a power cut.**

That journal is called the write-ahead log (WAL):

1. A change goes into the journal first and into the data files afterwards.
2. `COMMIT` reports success only once the "committed" record is on disk.
3. When the machine comes back, PostgreSQL reads the journal and redoes whatever was committed but had not reached the data files. A transaction without a "committed" record is dropped.

## UPDATE locks the row when two transactions change one wallet

**Let the database subtract inside the `UPDATE`: the row being changed is locked, and whoever comes second waits and works from the new balance.**

The cash wallet holds 300,000. An and Bình both want to take 200,000, at the same moment, and each runs this in a transaction of their own:

```sql
UPDATE wallet SET balance = balance - 200000
WHERE id = 1 AND balance >= 200000;
```

1. An's `UPDATE` runs first, and row 1 is locked until An commits. Bình's statement waits, while a plain `SELECT` does not wait and still sees the old balance.
2. An commits. PostgreSQL checks Bình's condition again on the new balance, 100,000.
3. That is not enough, so Bình gets `UPDATE 0`: no row was changed.

If the Java programs read the balance, did the maths themselves and ran `SET balance = 100000`, the two would take 400,000 and the wallet would drop by 200,000. This bug is called a lost update. Just adding `BEGIN` and `COMMIT` does not help, because the number came from old data.

While a transaction is open, others keep waiting, so keep it short. Do slow work, such as sending an email or waiting for a button press, before `BEGIN` or after `COMMIT`.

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
