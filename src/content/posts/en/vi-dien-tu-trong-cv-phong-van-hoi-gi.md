---
title: "An e-wallet project on your CV: what will interviewers ask?"
description: "Seven follow-up questions an e-wallet project invites: two debits at once, client retries, deadlocks, the ledger, Kafka, Redis and deploys. Each has the points to make, a weak answer, and CV lines that only claim what you really did."
date: 2026-12-28
area: system-design
level: mid
access: free
kind: practice
series: backend-advanced
coverIcon: "lucide:wallet"
tags: [pet-project, e-wallet, cv, interview, spring-boot, postgresql]
---

:::summary
```mermaid
flowchart LR
  C["A line on your CV"] --> Q["How did you do it?"]
  Q --> W["What if it fails?"]
  W --> E["Evidence: a test, a number"]
```

- An e-wallet is a good CV project: one wrong unit of money shows at once, so there is plenty of real work to talk about.
- Anyone can write "Kafka, Redis, microservices". The questions will go to **where it breaks**.
- Have **evidence** ready for every line: a test, a number you measured, something you broke on purpose.
- If you have not done a part, leave it off the CV or say so.

**Read on if:** you are about to put a personal project with money, orders or balances on your CV.
:::

## 1. Seven likely questions

### 1.1 Two requests withdraw from one account at the same time. What happens?

**Say:** reading the balance, subtracting in Java and writing it back is wrong, because both requests read the same old balance. Lock the row (`SELECT ... FOR UPDATE`), or check and subtract in one statement:

```sql
UPDATE account SET balance = balance - :amount
WHERE id = :id AND balance >= :amount;
-- 0 rows: not enough money
```

**Weak answer:** "I use `@Transactional`." At PostgreSQL's default isolation level (Read Committed), a transaction alone does not stop this.

### 1.2 The client loses its connection and retries. Why is the money not taken twice?

**Say:** the client sends an `Idempotency-Key`. The server stores it in a unique column, **in the same transaction** as the transfer. When the key comes back, it returns the earlier result.

**Follow-up:** "Same key, different amount?" That is a client error. Reject it; do not return the old result.

### 1.3 A pays B while B pays A. Can it deadlock?

**Say:** yes, if each transfer locks its source account first. Always lock the two accounts in the same order, such as the lower id first, and no waiting cycle can form.

**Weak answer:** "The database handles it." PostgreSQL does detect the deadlock and cancel one transaction, but the user gets an error, and you must say who retries.

### 1.4 You have a balance column. Why a ledger?

**Say:** the balance tells you how much is left; the ledger tells you **why**. Each transfer writes two lines that add up to zero. To fix a mistake, add a reversing entry and leave the old line alone.

### 1.5 Why Kafka here?

**Say:** so side work such as notifications cannot slow down or break a transfer. Then name the cost: if the service dies after the database commit and before the send, the event is lost, so you need an outbox. Consumers can get duplicates and must filter them.

**Weak answer:** "For high load." The next question will be "how high?".

### 1.6 Redis goes down. Does the wallet still work?

**Say:** what happens at each place that uses Redis. Without the cache, reads go to the database and get slower. The balance used for a debit **never** comes from the cache.

### 1.7 The new release is broken. What do you do?

**Say:** how you find out (health checks, error rate), how you go back to the old version, and whether the migration still works with the old code. If it only runs on your machine, say it is not deployed.

## 2. How to write it on the CV

A good line has **a problem, what you did, and evidence**. Compare:

| A line that invites hard questions | A line with its answer ready |
| --- | --- |
| Built an e-wallet with microservices, Kafka, Redis | Retried transfers never debit twice: `Idempotency-Key` stored in the same transaction, tested with 20 parallel requests |
| Handles high load | Load tested with k6, found and fixed one slow SQL query, recorded before and after |
| Applied CI/CD | Every push runs tests in GitHub Actions against a real PostgreSQL with Testcontainers |

The right column is only a pattern. **Write only what you did**, with numbers you measured.

:::pitfall[Every extra technology opens another set of questions]
Write "Kubernetes" after trying it once and you will be questioned like someone who runs it. A personal project should list few technologies, and you should know how each one fails.
:::

## 3. Test yourself before you apply

Put the project on your CV once you can do all four:

- [ ] There is a test with many withdrawals from one account, and it goes **red** when you remove the lock.
- [ ] Sending the same request 10 times changes the balance once.
- [ ] With the code closed, you can draw the path of one transfer in two minutes.
- [ ] For each technology on the CV, you can say what you lose without it and what happens when it dies.

Code written by AI can go on the CV too, as long as you can explain every line and have checked it yourself.

## 4. Build one from scratch

No project to talk about yet? Start with the smallest part: accounts, balances and database constraints. [Chapter 1 of the e-wallet course](https://steelreed.com/en/courses/ewallet/1/) is free, with a starter project and tests that run on your machine. The later chapters are paid and go on to Kafka, Redis and a deploy to AWS. The chapters are in Vietnamese only.

More practice:

- [Introduce your most recent project](https://steelreed.com/en/interview/behavioral/introduce-your-recent-project/)
- [Isolation levels and read anomalies](https://steelreed.com/en/interview/transactions/isolation-levels-read-anomalies/)
- [SQL types for money](https://steelreed.com/en/interview/data-modeling/sql-data-types-money-int-varchar/)

## References

- [PostgreSQL: Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [PostgreSQL: Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html)
