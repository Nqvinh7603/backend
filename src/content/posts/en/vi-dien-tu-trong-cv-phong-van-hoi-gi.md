---
title: "An e-wallet project on your CV: what will interviewers ask?"
description: "Put an e-wallet project on your CV and interviewers will ask about the places where it breaks. Seven questions you are likely to get and how to answer them, the answers that give away you haven't done it, and how to rewrite the CV line from what you really did."
date: 2026-12-28
area: work
level: mid
access: free
kind: practice
series: backend-advanced
coverIcon: "lucide:wallet"
tags: [pet-project, e-wallet, cv, interview, spring-boot, postgresql]
---

:::summary
An e-wallet is a good project for a CV, because being off by one dong shows immediately, so you have real stories to tell. Interviewers will ask where it breaks, and the most convincing answer is a test or a number you measured yourself. If you haven't done a part, leave it out.
:::

Your CV has the line "Built an e-wallet with microservices, Kafka, Redis". The interviewer reads it, nods, and asks: "There is 100k in the wallet, and I tap withdraw 80k on two phones at the same time. What happens?" You say you used `@Transactional`. The next question is: "And why does that stop the second withdrawal?"

Anyone can write down the names of technologies, so they will ask how the system handles failures. For each line on your CV, the questions usually come in this order:

```mermaid
flowchart LR
  C["A line on your CV"] --> Q["How did you do it?"]
  Q --> W["What if it fails?"]
  W --> E["Evidence: a test, a number"]
```

## Concurrent withdrawals, Idempotency-Key and transfer deadlocks

There are three questions about money you will almost certainly get. The first is about two withdrawals at the same time. If your code reads the balance, subtracts in Java and writes it back, both requests read 100, both see enough money, and both go through. `@Transactional` doesn't prevent it, because at PostgreSQL's [default isolation level](https://steelreed.com/en/interview/transactions/isolation-levels-read-anomalies/) two transactions can still read the same old number. Let the database check and subtract in one statement:

```sql
UPDATE account SET balance = balance - :amount
WHERE id = :id AND balance >= :amount;
-- 0 rows: not enough money
```

The second request has to wait for the first, then finds only 20 left and changes no rows. The other way is to lock the row before reading it, with `SELECT ... FOR UPDATE`.

The second question: "The network drops during a transfer and the app sends it again. Why isn't the money taken twice?" The app has to send a code of its own for each tap of the button, called an `Idempotency-Key`. The server stores it in a column that doesn't allow duplicates, in the same transaction as the transfer. When it sees an old code, it returns the old result. They often add: what if the code is the same and the amount is different? That is a mistake by the caller, and you have to refuse it.

The third: "A sends money to B, and at that moment B sends money to A." Each transfer locks its source account first and then waits for the other one, so the two wait for each other forever, which is called a deadlock. PostgreSQL detects it and cancels one of them, but the user sees an error. Avoid it from the start by always locking in the same order, for example the account with the smaller id first, whichever way the money goes.

## The ledger and the balance column in an e-wallet

The next one is usually "you already have a balance column, so why add a ledger?". The balance tells you how much is left, but when a customer calls and asks "why am I missing 50k?", it has no answer. A ledger is a table that records every movement of money. Each transfer writes two rows, one minus and one plus, and together they add up to 0. If something was recorded wrongly, you add a reverse entry and leave the old row alone. You can add up the ledger at any time to check that the balance is right. If your project doesn't have this table yet, add it before you think about Kafka.

## Kafka, Redis and rollback when the system fails

Answer "why do you need Kafka?" with "to handle high load", and the next question is "how much load?". The real reason is usually smaller: sending a notification shouldn't slow down or break a transfer, so you run it separately through Kafka. Then name the drawback yourself. If the app saves to the database and crashes before sending, the message is lost, and that is why the outbox table exists: write the message to the database in the same transaction and send it afterwards. The receiver will sometimes get a message twice, so it has to drop the duplicate.

"If Redis dies, does the wallet still work?" If it is only a cache, the app reads straight from the database, slower but still correct. The balance you subtract from comes from the database, never from the cache.

"The new release is broken. What do you do?" Explain how you find out that it is broken, how you go back to the previous version, and whether the old code still works with the changed tables. If it has only ever run on your machine, say you haven't deployed it. Telling the truth is far better than making something up and failing the next question.

## How to describe an e-wallet project on your CV

A good CV line usually names a problem, how you handled it, and what proves it works. "Built an e-wallet with microservices, Kafka, Redis" could become:

> Transfers are never charged twice when a client retries: the `Idempotency-Key` is stored in the same transaction, with a test that sends 20 requests in parallel.

"Handles high load" becomes the load test you ran with k6, which SQL query turned out to be slow, and the numbers before and after the fix. These are only examples, so write what you did and the numbers you measured.

List few technologies. If you tried Kubernetes once and write it down, you will be questioned like someone who uses it every day. Parts written by an AI can stay, as long as you can explain every line.

## Checking your e-wallet project before you send the CV

Try these four things yourself:

- [ ] You have a test in which many requests withdraw from one account, and it fails when you remove the lock or the `balance >= :amount` condition.
- [ ] Send the same request 10 times and the balance changes once.
- [ ] Close the code and draw the path of one transfer in two minutes.
- [ ] For each technology on the CV, you can say what you would lose without it.

If you have no project yet, start with the smallest part: accounts, balances and constraints in the database. [Chapter 1 of the Build an e-wallet course](https://steelreed.com/en/courses/ewallet/1/) is free to read and comes with a starter project and tests that grade it on your machine, and the later chapters are paid. The course is in Vietnamese only. Once you have a project, practise [introducing your most recent project](https://steelreed.com/en/interview/behavioral/introduce-your-recent-project/), because that is where the interview usually starts.
