---
title: Transactions
goal: Turn several statements into one action that either finishes completely or never happened.
minutes: 17
---

You move 200,000 đồng from your cash wallet to your bank account. That takes two `UPDATE`s: subtract here, add there. The first has just finished when the power goes out. The money has left one wallet and never reached the other.

## In plain words

A **transaction** wraps several statements into **one action**: either all of it happens, or it is as if none of it did.

- `BEGIN`: open the wrapper.
- `COMMIT`: confirm; from now on every change is real.
- `ROLLBACK`: give up; the rows you changed go back to what they were.

It is like an online shopping cart: until you press "Place order", the shop has received nothing.

## Try it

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

Now change your mind halfway:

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

An `UPDATE` without `WHERE` set both wallets to 0, and `ROLLBACK` got them back. When you change data that matters, `BEGIN`, make the change, look at it, and only then `COMMIT`.

Without `BEGIN`, each statement is a transaction of its own and is confirmed as soon as it finishes.

## Inside the machine

**What if the machine dies halfway?** PostgreSQL keeps a journal called the **write-ahead log**. Every change goes into the log before the data page it belongs to is written to disk, and `COMMIT` reports success only once the "committed" record is safely on disk. When the machine comes back, PostgreSQL reads the log and redoes changes that had not reached the data files; a transaction with no "committed" record counts as never having happened.

So a power cut after the subtraction loses nothing: there was no `COMMIT`, and the cash wallet is still full.

**What do other people see?** Until you `COMMIT`, everyone else still reads the old balances.

**What if two people change the same row?** The cash wallet holds 300,000 đồng, and An and Bình both want to take out 200,000. Both run this:

```sql
UPDATE wallet SET balance = balance - 200000
WHERE id = 1 AND balance >= 200000;
```

| Moment | An | Bình |
| --- | --- | --- |
| 1 | `BEGIN`, runs the `UPDATE`, gets `UPDATE 1` | `BEGIN` |
| 2 | holds the lock on row 1 | runs the `UPDATE` and has to **wait** |
| 3 | `COMMIT` | still waiting |
| 4 | | may continue, reads the new balance, 100,000 |
| 5 | | `balance >= 200000` is false, gets `UPDATE 0` |

Whoever changes a row holds a **lock** on it until `COMMIT` or `ROLLBACK`. The next person waits, then checks the condition again on the new data. People who only read do not have to wait.

## Common mistakes

**Reading the balance into Java, calculating, then writing the new number.** An and Bình both read 300,000, both work out 100,000, both run `SET balance = 100000`. Money was taken twice but the wallet went down once. Wrapping it in `BEGIN` and `COMMIT` as above does not fix this by itself, because the number was calculated from old data. Let the database do the maths: `SET balance = balance - 200000`.

**Carrying on after an error.** Move 600,000 when the wallet holds only 300,000:

```sql fails
BEGIN;
UPDATE wallet SET balance = balance + 600000 WHERE id = 2;
UPDATE wallet SET balance = balance - 600000 WHERE id = 1;
```

```output
ERROR:  new row for relation "wallet" violates check constraint "wallet_balance_check"
DETAIL:  Failing row contains (1, Tiền mặt, -300000).
```

From here on the transaction has failed. Anything else you send is refused:

```sql fails
SELECT * FROM wallet;
```

```output
ERROR:  current transaction is aborted, commands ignored until end of transaction block
```

The only way out is to end it. Even if you type `COMMIT`, PostgreSQL does a `ROLLBACK`:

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

The 600,000 đồng already added to the bank was taken back as well.

**Opening a transaction and leaving it open.** As long as you hold a lock, others wait. Do not send emails or wait for a user to press a button between `BEGIN` and `COMMIT`.

## Your turn

1. Open any exercise in [SQL practice](https://steelreed.com/practice/sql/) and paste in the part above that creates the two wallets, with one extra line, `COMMIT;`, right after it. The page sends your whole script at once, and without that line the `ROLLBACK` in step 3 would remove the table too.
2. Write a transaction that moves 100,000 đồng from the bank to cash, `COMMIT`, then `SELECT` both wallets.
3. Change `COMMIT` to `ROLLBACK` and run it again.

You have it right when both balances change in step 2, neither changes in step 3, and the **total** is always 1,500,000.

## Check yourself

::::deep[`COMMIT` reports success and one second later the power goes out. Is the transfer lost?]
No. `COMMIT` reports success only when the log is safely on disk. After a restart, PostgreSQL uses the log to rebuild that change.
::::

::::deep[Why does Bình get `UPDATE 0` and not an error?]
Bình's statement is valid; by the time its turn came, no row met the condition any more. The program has to read that number, say "not enough money", and add nothing on the other side.
::::

::::deep[You run just one UPDATE. Do you need `BEGIN`?]
It is not required, because a single statement is already a transaction. Use `BEGIN` when you want to look at the result before confirming it.
::::

## When an interviewer asks

:::interview[What is a transaction, and what does ACID mean?]{level=junior}
**A transaction is a group of statements treated as one action: all of it happens or none of it does. ACID names the four things it guarantees.**

Atomicity: all or nothing. Consistency: the data still obeys the rules you declared. Isolation: transactions running at the same time do not see each other's unfinished work. Durability: once committed, it stays, even through a power cut.
:::
