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

Your CV has the line "Built an e-wallet with microservices, Kafka, Redis". The interviewer asks: "There is 100k in the wallet, and I tap withdraw 80k on two phones at the same time. What happens?" You say you used `@Transactional`. The next question is: "And why does that stop the second withdrawal?"

For each line on your CV, the questions usually come in this order:

```mermaid
flowchart LR
  C["A line on your CV"] --> Q["How did you do it?"]
  Q --> W["What if it fails?"]
  W --> E["Evidence: a test, a number"]
```

## Concurrent withdrawals, Idempotency-Key and transfer deadlocks

**`@Transactional` alone doesn't stop a double withdrawal. Let the database check and subtract in one statement.**

```sql
UPDATE account SET balance = balance - :amount
WHERE id = :id AND balance >= :amount;
-- 0 rows: not enough money
```

At PostgreSQL's [default isolation level](https://steelreed.com/en/interview/transactions/isolation-levels-read-anomalies/), two transactions can still read the same balance of 100. With this statement the second request waits, finds only 20 left and changes no rows.

| Question | Answer |
| --- | --- |
| Two withdrawals at once? | The `UPDATE` above, or lock the row before reading with `SELECT ... FOR UPDATE` |
| The app resends. Why isn't it charged twice? | Each tap has an `Idempotency-Key`, stored in a column without duplicates, in the same transaction as the transfer. An old key returns the old result |
| Same key, different amount? | The caller's mistake; refuse it |
| A and B pay each other at once? | They wait for each other forever (a deadlock), and PostgreSQL cancels one. Avoid it by always locking the smaller account id first |

## The ledger and the balance column in an e-wallet

**The balance says how much is left, the ledger says why. If your project has no ledger, add it before you think about Kafka.**

- A ledger records every movement of money, so you can answer "why am I missing 50k?".
- Each transfer writes two rows, one minus and one plus, adding up to 0.
- If something was recorded wrongly, add a reverse entry and leave the old row alone.
- You can add up the ledger at any time to check the balance.

## Kafka, Redis and rollback when the system fails

**Answer "why do you need this?" with the real reason in your project, then name the drawback yourself.**

| Question | Answer |
| --- | --- |
| Why Kafka? | Sending a notification shouldn't slow down or break a transfer. Say "to handle high load" and they ask "how much load?" |
| The app crashes before sending the message? | Write it to an outbox table in the same transaction and send it afterwards. The receiver drops duplicates |
| If Redis dies, does the wallet still work? | As a cache only, yes, slower but correct. The balance you subtract from always comes from the database |
| The new release is broken. What do you do? | How you find out, how you go back, and whether the old code works with the changed tables |

If you haven't deployed it, say so. Make something up and you may fail the next question.

## How to describe an e-wallet project on your CV

**A good CV line names a problem, how you handled it, and what proves it works.**

"Built an e-wallet with microservices, Kafka, Redis" could become:

> Transfers are never charged twice when a client retries: the `Idempotency-Key` is stored in the same transaction, with a test that sends 20 requests in parallel.

- "Handles high load" becomes the load test you ran with k6, which SQL query was slow, and the numbers before and after the fix.
- These are only examples, so write what you did and the numbers you measured.
- List few technologies. If you tried Kubernetes once, you will be questioned like someone who uses it every day.
- Parts written by an AI can stay, as long as you can explain every line.

## Checking your e-wallet project before you send the CV

**Try all four of these yourself, and only then send the CV.**

- [ ] You have a test in which many requests withdraw from one account, and it fails when you remove the lock or the `balance >= :amount` condition.
- [ ] Send the same request 10 times and the balance changes once.
- [ ] Close the code and draw the path of one transfer in two minutes.
- [ ] For each technology on the CV, you can say what you would lose without it.

If you have no project yet, start with accounts, balances and constraints in the database. [Chapter 1 of the Build an e-wallet course](https://steelreed.com/en/courses/ewallet/1/) is free, with a starter project and tests that grade it on your machine; later chapters are paid. The course is in Vietnamese only.

Once you have a project, practise [introducing your most recent project](https://steelreed.com/en/interview/behavioral/introduce-your-recent-project/), because that is where the interview usually starts.
