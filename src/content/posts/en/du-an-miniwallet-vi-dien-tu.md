---
title: "MiniWallet: one e-wallet pet project that grows with the backend roadmap"
description: "One e-wallet project that grows phase by phase, in place of twenty separate demos. Why this subject, what each phase builds, when to split into services, and which parts to type yourself so you can still explain them in an interview."
date: 2026-11-20
area: system-design
level: mid
access: free
kind: practice
series: backend-advanced
tags: [pet-project, e-wallet, spring-boot, microservices, learning, ai-agent]
---

:::summary
MiniWallet is a small e-wallet that the hands-on labs on this site build together, each one adding a piece in 30 to 45 minutes. It starts as plain Java, becomes one service with a database, and is split only in phase 3. You type the part that handles money, an agent does the scaffolding, and afterwards it questions you about your code.
:::

::::sheet
### Why an e-wallet
A transfer is small, but **one wrong cent shows immediately**, so it pulls in most backend mechanisms interviewers ask about.

- Debit and credit: transactions, locks
- Resent requests: idempotency (repeating changes nothing)
- Telling other services: outbox, Kafka
- Fast balance reads: Redis cache

### Target architecture
The React UI goes through the **gateway**; behind it sit four services that notify each other through **Kafka**.

| Layer | Parts | Job |
| --- | --- | --- |
| Edge | `gateway`, `auth-service` | JWT, rate limit |
| Business | `wallet`, `payment`, `notification` | Money, top-up, notices |
| Infrastructure | PostgreSQL, Redis, Kafka | Store, cache, events |

### Six phases
Each phase adds **one layer of difficulty**. Services are split only in phase 3, once one service works correctly.

```mermaid
flowchart TD
  P0["0 · Plain Java: wallet-core"] --> P1["1 · One Spring Boot service"]
  P1 --> P2["2 · Reliable: idempotency, outbox, cache"]
  P2 --> P3["3 · Split: payment, notification, Kafka"]
  P3 --> P4["4 · Edge: gateway, auth, SSE"]
  P4 --> P5["5 · Operate: Compose, CI, k6"]
  P5 -.-> P6["6 · Extension: buy now, pay later"]
```

### What you write, what agents write
Whatever you **must explain in an interview**, you type yourself; boilerplate goes to the agent.

| Who writes | What |
| --- | --- |
| You | Domain, transaction boundaries, SQL |
| You | Tests that prove a race |
| Agent | `pom.xml`, Compose, UI, test data |

### The loop for every lab
Each lab goes through all **five steps**, about 30–45 minutes.

```mermaid
flowchart TD
  A["Write it yourself"] --> B["Run it"]
  B --> C["Break it on purpose"]
  C --> D["Explain aloud, 2 minutes"]
  D --> E["Agent grills you: 3 questions"]
```

### Remember
- One project, six phases, one small piece per post.
- One service first; split in phase 3.
- WebFlux only in the gateway and SSE.
- You type the core; the agent only asks.
### Interview points
- Why not microservices from day one? → Boundaries unclear, only adds network failures.
- Where do you use WebFlux? → Gateway and SSE; business services use MVC.
- Transfer safe to retry? → Unique `Idempotency-Key`, stored in the same transaction.
- Installment collection job runs twice? → A fixed key per installment, conditional update `WHERE status = 'DUE'`.
### Common mistakes
- Letting the agent write the core, then only reading it.
- Standing up all five services on day one.
- Using WebFlux for a service that calls blocking JPA.
::::

There are twenty demos on your machine, about 200 lines each: one tries Redis, one tries Kafka, one does login. They all run. Then in an interview somebody asks: "Two transfers of 500,000 VND from the same wallet, pressed at the same moment. What happens?" You know the keywords for an answer, but you have no code of your own to talk about.

Separate demos can't teach this, because you never have to come back next week and change them. A project that grows makes you do that. A hasty decision this week hurts next week, and fixing it is when you understand it.

## Why moving money

Take from one wallet, add to another; it sounds like two SQL statements. But one missing dong shows up at once, so you can't look away. Two transfers at the same time need a lock. A flaky network makes the customer press again, so you need idempotency, where sending twice still charges once. Telling other services needs an outbox, and frequent balance reads need a cache. Most of what a technical round asks about sits inside one feature that a single person can build.

## From plain Java to several services

```mermaid
flowchart LR
  P0["0. Plain Java"] --> P1["1. One service + DB"] --> P2["2. Safe retries"]
  P2 --> P3["3. Split services"] --> P4["4. Gateway, auth"] --> P5["5. Operations"]
  P5 -.->|"optional"| P6["6. Buy now, pay later"]
```

- Phase 0: `Money`, `Account`, `LedgerEntry`, `TransferService`, all in memory, no Spring yet.
- Phase 1: `wallet-service` on PostgreSQL, with REST for accounts, balances and transfers, tested with Testcontainers.
- Phase 2: safe to resend. `Idempotency-Key`, an outbox table, a Redis cache, a limit on transfers per minute.
- Phase 3: split out `payment-service` and `notification-service`, connect them with Kafka, turn top-ups into a saga.
- Phase 4: a `gateway` that checks JWTs, an `auth-service`, and SSE to announce incoming money.
- Phase 5: Docker Compose, CI, logs, metrics, tracing, load tests with k6.
- Phase 6, if you feel like it: buy now, pay later.

You don't have to go all the way. After phase 2 you already have enough to talk about in a mid-level interview.

## Don't split before phase 3

On day one everybody wants five services, like a big company. You then spend weeks on Kafka and gateway configuration before a single transfer works, and with every bug you have to guess whether it was the code or the network.

In phases 1 and 2 the debit and the credit share one transaction, and the database takes care of everything. In phase 3 a top-up crosses two services and that shared transaction is gone. Messages can arrive twice, late, or after you have already cancelled. That is when you see what saga and outbox are for, and you get a before-and-after story to tell.

Someone will also ask why you don't use WebFlux. In MiniWallet it appears only in the `gateway`, which just forwards, and in SSE, which holds many connections for a long time. Services with `@Transactional` use Spring MVC with virtual threads. Calling JPA inside a WebFlux handler blocks the event loop, and a few slow queries are enough to freeze the whole service.

## One million dong in three instalments

Here is a small piece of phase 6, to show how big each lab is. A customer buys something for 1,000,000 VND and pays in three instalments. It doesn't divide evenly, so where does the leftover go?

```java
static long[] split(long total, int n) {
    long[] parts = new long[n];
    long base = total / n;                    // 333333
    for (int i = 0; i < n; i++) parts[i] = base;
    parts[n - 1] += total - base * n;         // last instalment takes the remainder
    return parts;
}

split(1_000_000, 3);   // [333333, 333333, 333334]
// invariant test: sum of parts == order price, for every price and every n
```

Vietnamese dong has no smaller unit, so store it as a whole number. The part most worth writing is the test on the last line: the instalments always add up to the order price, for every price and every number of instalments. Once that exists, nobody can change the split and lose a dong.

::::deep[Rerunning the collection job without charging twice]
With buy now, pay later, the platform pays the shop first and then collects from the customer in instalments. The credit limit is held by a conditional update: `UPDATE credit_line SET used = used + :x WHERE credit_limit - used >= :x`.

Every day a job picks the instalments with `status = 'DUE' AND due_date <= today`. For each one:

1. Call `wallet-service` to debit, with the fixed key `installment-{id}`. If it was already debited, the wallet returns the earlier result. The wallet stores the key only when the debit succeeds. If it also stored "not enough money", a customer who topped up the next day would still get the old error.
2. `UPDATE installment SET status = 'PAID' WHERE id = ? AND status = 'DUE'`. Zero rows means another run already finished it.
3. If the wallet is short, leave it `DUE`. Past the deadline it becomes `OVERDUE`, and the late fee is its own ledger row.

Locking the job with a Quartz cluster or ShedLock only makes duplicate runs rarer. What prevents double charges is the key and the conditional update. In real life this is lending and needs a licence and KYC; this project uses fake money.
::::

## What you type yourself

An agent can write this whole project in an afternoon, and you would be back where you started: code that runs and that you can't explain. So divide it like this. `pom.xml`, Docker Compose, the React UI and test data go to the agent. The transfer logic, where a transaction opens and closes, the SQL, and the test that proves two transfers race are yours to type.

After each lab, take out the lock or the index and watch how it breaks. Then close the file and talk aloud for two minutes as if you were answering. Wherever you stumble, let the agent keep asking:

```text
You are a senior Java backend interviewer. Below is code I wrote MYSELF
for MiniWallet and the three questions from the lab.
- Ask one question at a time and wait for my answer; push on vague answers.
- Do NOT write solutions or fix my code; point at suspicious lines.
- At the end: score each question 1–5 and name 2 things I should revise.
```

The labs are listed by phase on the [exercises page](https://steelreed.com/en/project/). The first one has you write `Money` and watch it break in a `HashSet`, and you can do it tonight.

## Exercises

### Exercise 1: Pick between two plans

The agent offers two plans. One builds the gateway, auth, wallet, payment, notification and Kafka in the first week. The other starts with one `wallet-service` on PostgreSQL and splits later. Which do you choose, why, and what would change your mind?

::::deep[Solution to Exercise 1]
The second. In the first week you don't know where the boundaries are, so splitting now is guessing, and a wrong guess costs far more to fix between two services than between two packages.

Change your mind when there is a concrete reason: two teams that must deploy independently, or one part with a very different load from the rest. For a one-person project a valid reason is to learn, and phase 3 is there for that.
::::

## Useful phrases for interviews

::::deep[Phrases and sample sentences]
- "My pet project is an e-wallet that I grew in phases."
- "Every balance change is a new ledger entry."
- "The idempotency key makes a transfer safe to retry."
- "I split the services only after the boundaries were clear."
- "I let the agent write boilerplate, not the domain logic."
- "I wrote a test that proves the race condition."
- "JDBC is a blocking call, so those services stay on Spring MVC."
- "The trade-off of splitting was losing the single transaction."
- "The last installment takes the remainder."
- "We hold the credit limit with a conditional update."
- "An overdue installment gets a late fee as a separate ledger entry."
- "Merchant settlement is reconciled every day."
::::
