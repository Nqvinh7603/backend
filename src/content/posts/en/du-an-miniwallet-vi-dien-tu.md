---
title: "MiniWallet: one e-wallet pet project that grows with the backend roadmap"
description: "The plan for MiniWallet, the project behind the site's hands-on labs: why an e-wallet, the target architecture, six phases from plain Java to several services, an optional buy-now-pay-later phase, where WebFlux fits, and the rules for working with agents so you write the core yourself."
date: 2026-11-20
area: system-design
level: mid
access: free
kind: practice
series: backend-advanced
tags: [pet-project, e-wallet, spring-boot, microservices, learning, ai-agent]
---

:::summary
```mermaid
flowchart LR
  P0["0. Plain Java"] --> P1["1. One service + DB"] --> P2["2. Safe retries"]
  P2 --> P3["3. Split services"] --> P4["4. Gateway, auth"] --> P5["5. Operations"]
  P5 -.->|"optional"| P6["6. Buy now, pay later"]
```

- MiniWallet is the e-wallet every "Build it yourself" lab on the site adds to; each lab is one 30–45 minute piece.
- A money transfer forces transactions, locks, idempotency, outbox, cache and messaging.
- Phases 0–2 have **one** service; the split waits until phase 3, so you see what gets harder.
- Business services use Spring MVC + virtual threads; WebFlux only at the gateway and the SSE endpoint.
- You type the core; the agent writes scaffolding, then plays the interviewer.

**Read on if:** you vibe-code working products but can't explain your own code in an interview.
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

## 1. The problem

You have 20 separate demos of 200 lines each, and none had to live with an earlier decision. An interviewer asks "what if two 500,000 VND transfers run at once" and you have no real code to talk about. This post is the **plan**; the code and measurements live in each lab.

## 2. Key idea

A project that grows forces you to change code you wrote last week. A transfer is small enough to build alone, but one wrong cent shows immediately.

| Phase | Goal | Build |
| --- | --- | --- |
| 0 | Correct money model | `Money`, `Account`, `LedgerEntry`, `TransferService` in memory |
| 1 | One service with a DB | `wallet-service`: REST accounts, balance, transfers; Testcontainers |
| 2 | Safe under retries | `Idempotency-Key`, outbox table, Redis cache, rate limit |
| 3 | Split services | `payment-service`, `notification-service`, Kafka, top-up saga |
| 4 | Edge layer | `gateway` (JWT, rate limit), `auth-service`, SSE |
| 5 | Operations | Docker Compose, CI, logs, metrics, tracing, k6 load test |
| 6 (optional) | Buy now, pay later | `bnpl-service`: credit limit, instalment schedule, collection job |

### 2.1 Why split only in phase 3?

In phase 3 a top-up crosses two services, so you **lose the shared transaction** and messages can arrive twice or late. Only then do saga and outbox have a reason to exist, and the refactor becomes a story for the interview.

### 2.2 Where does WebFlux go?

| Choice | Use when | Don't use when |
| --- | --- | --- |
| WebFlux | `gateway` only forwards; SSE holds long connections | the service calls blocking JPA or JDBC |
| Spring MVC + virtual threads | `wallet-service`, `payment-service` with `@Transactional` | you need backpressure or streaming |
| One service | phases 0–2, boundaries are still guesses | you have a concrete reason to split |

Calling JPA inside a WebFlux handler **blocks the event loop**: a few slow queries can stall the whole service.

## 3. In Java

A phase 6 piece: split 1,000,000 VND into 3 instalments. VND has no minor unit, so store money as whole dong (`long`).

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

::::deep[Buy now, pay later: a rerun collection job never charges twice]
BNPL lets people buy **before they have the money**: the platform pays the shop, then collects in instalments. The credit limit is held with a conditional update: `UPDATE credit_line SET used = used + :x WHERE credit_limit - used >= :x`.

A daily job picks instalments with `status = 'DUE' AND due_date <= today`. For each:

1. Call `wallet-service` to debit with a fixed key `installment-{id}`; a rerun after a successful debit gets the old result back. The wallet stores the key only when the debit **succeeds**; if it also stored "not enough money", every later day would get that same error.
2. `UPDATE installment SET status = 'PAID' WHERE id = ? AND status = 'DUE'`; 0 rows means another run already handled it.
3. Not enough money keeps it `DUE`; past the grace period it becomes `OVERDUE` and the late fee is its own ledger row.

A job lock (Quartz cluster, ShedLock) only reduces duplicate runs; the key and the conditional update prevent double charges. Real BNPL is lending and needs a licence and KYC; the pet project uses fake money.
::::

## 4. Working with AI

**Hand to AI:** `pom.xml`, Docker Compose, the React UI, test data. **Type yourself:** domain logic, transaction boundaries, SQL, the test that proves a race.

**Check after each lab:**

- [ ] You can close the file and rewrite `TransferService` on paper.
- [ ] You ran it and looked at real tests, logs and SQL results.
- [ ] You removed a lock or an index on purpose and saw how it breaks.
- [ ] You can talk for 2 minutes as if answering an interviewer.

```text
You are a senior Java backend interviewer. Below is code I wrote MYSELF
for MiniWallet and the three questions from the lab.
- Ask one question at a time and wait for my answer; push on vague answers.
- Do NOT write solutions or fix my code; point at suspicious lines.
- At the end: score each question 1–5 and name 2 things I should revise.
```

## 5. Exercises

### Exercise 1: Pick between two plans

The agent proposes: (A) build the gateway, auth, wallet, payment, notification and Kafka in week one; (B) one `wallet-service` with PostgreSQL, split later. Pick one, give your reason, and say what would change your choice.

::::deep[Solution to Exercise 1]
Pick **B**. With A you spend weeks configuring Kafka and the gateway before a single correct transfer exists; the service boundaries are guesses, and every bug is mixed with network errors. B lets a transaction keep data consistent, and in phase 3 you see for yourself what breaks when you split.

The choice changes once there is a concrete reason to split: two teams that must deploy independently, or one part that must scale very differently from the rest.
::::

## Summary

- One growing project teaches more than twenty separate demos.
- A transfer pulls in transactions, locks, idempotency, outbox, cache, messaging.
- One service first; split in phase 3 once there is a reason.
- WebFlux for the gateway and SSE; MVC + virtual threads for transactional services.
- Type the core yourself; the agent scaffolds and asks the hard questions.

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

---

Self-compiled notes from official documentation and hands-on practice.
