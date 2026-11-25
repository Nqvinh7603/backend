---
title: "MiniWallet: one e-wallet pet project that grows with the backend roadmap"
description: "The plan for MiniWallet, the project behind the site's hands-on labs: why an e-wallet, the target architecture, six phases from plain Java to several services, an optional buy-now-pay-later phase, where WebFlux fits, and the rules for working with agents so you write the core yourself."
date: 2026-11-20
area: system-design
level: mid
kind: practice
series: backend-advanced
tags: [pet-project, e-wallet, spring-boot, microservices, learning, ai-agent]
---

Vibe-coding with agents gives you a working product, and then in the interview you cannot explain your own code. MiniWallet is the e-wallet project that every hands-on lab on this site builds on. It is a **plan**: no code yet, so no measurements.

:::summary
- One project that grows with the roadmap; each core post adds one piece, 30–45 minutes of work.
- An e-wallet, because money transfers force transactions, locking, idempotency, outbox, cache and messaging.
- Six phases: plain Java → one service → reliable → split services → gateway and auth → operate.
- Optional phase 6: **buy now, pay later** (BNPL, like Fundiin): adds a credit limit, an installment schedule, a collection job.
- Start with **one** service; split only in phase 3, so you can answer "why split".
- Business services use Spring MVC + virtual threads; WebFlux only in the gateway and the SSE push endpoint.
- Trap #1: letting an agent write the core and only reading it; type the core, the agent writes boilerplate and grills you.

**Picture it:** building one house and extending it, instead of twenty cardboard models.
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

## 1. Why one project, and why an e-wallet

**Key idea:** a growing project forces you to live with earlier decisions, which separate demos never do; a money transfer alone pulls in most important backend mechanisms.

| Situation | Mechanism |
| --- | --- |
| Two concurrent transfers must not lose money | [isolation and locking](/en/posts/transaction-isolation-locking), [optimistic and pessimistic](/en/posts/optimistic-va-pessimistic-locking) |
| The client resends after a timeout | [idempotency](/en/posts/idempotency-trong-he-thong-phan-tan) |
| Other services must hear about the DB write | [saga, 2PC, outbox](/en/posts/distributed-transaction-saga-2pc-outbox) |
| Reading the balance fast without being wrong | [cache-aside](/en/posts/cache-aside-va-invalidation) |
| The bank calls back late or twice | [late IPN and reconciliation](/en/posts/thanh-toan-ipn-muon-va-doi-soat) |

## 2. Target architecture

**Key idea:** at the end of phase 5: a React UI, one gateway, four services, PostgreSQL, Redis, Kafka; the destination, not the starting point.

```mermaid
flowchart LR
  UI["React UI (Vite)"] --> GW["gateway (WebFlux)"]
  GW --> AUTH["auth-service"]
  GW --> WAL["wallet-service"]
  GW --> PAY["payment-service"]
  GW -->|"SSE"| NOTI["notification-service"]
  BANK["Fake bank"] -->|"late, duplicate IPN"| PAY
  WAL --> K{{"Kafka"}}
  PAY --> K
  K --> WAL
  K --> NOTI
  WAL --> PG[("PostgreSQL")]
  PAY --> PG
  AUTH --> PG
  WAL --> RD[("Redis")]
  GW --> RD
```

| Service | Responsibility | What you learn |
| --- | --- | --- |
| `wallet-service` | Accounts, balance, transfers | Transactions, locks, idempotency, outbox, cache |
| `payment-service` | Top-up through a fake bank | Late and duplicate IPN, saga |
| `notification-service` | Consumes events, tells the user | A consumer that survives duplicates, SSE |
| `gateway` | Routing, JWT, rate limit | Filtering requests at the edge |
| `auth-service` | Login, issues JWTs | [JWT](/en/posts/spring-security-rest-jwt-resource-server) |

Every service runs Spring Boot 4 on Java 21; the React (Vite) UI is mostly written by an agent.

::::deep[Tech per service and the three core tables of wallet-service]
| Service | Tech |
| --- | --- |
| `wallet-service` | Spring MVC, JPA, Flyway, PostgreSQL, Redis; also transaction history |
| `payment-service` | Spring MVC, Kafka; top-up through a fake bank gateway |
| `notification-service` | Kafka consumer, SSE on WebFlux; pushes data to the browser |
| `gateway` | Spring Cloud Gateway (WebFlux); the front door, routing |
| `auth-service` | Spring Security |

- `account(id, owner, balance, version)`: the `version` column is for optimistic locking.
- `ledger_entry(id, account_id, amount, transfer_id, created_at)`: the ledger. Every change in money is a new row; old rows are never updated.
- `transfer(id, from_account, to_account, amount, status, created_at)`: one transfer and its status.
::::

## 3. Six phases, and why the split waits until phase 3

**Key idea:** one goal per phase; phases 0–2 have **one** service, the split comes in phase 3 so you see for yourself what gets harder.

| Phase | Goal | What you build | Posts exercised |
| --- | --- | --- | --- |
| 0 | A correct money model | `wallet-core`: `Money`, `Account`, `LedgerEntry`, an in-memory `TransferService` | [BigDecimal](/en/posts/wrapper-bigdecimal-va-string), [JUnit 5](/en/posts/unit-test-junit-5-va-mockito) |
| 1 | One real service with a DB | `wallet-service`: REST for accounts, balance, transfers, history | [Locking](/en/posts/transaction-isolation-locking), [Testcontainers](/en/posts/test-spring-boot-slice-va-testcontainers) |
| 2 | Reliable under retries | `Idempotency-Key`, outbox table, Redis cache, rate limit | [Rate limiting](/en/posts/rate-limiting-thuat-toan-va-redis) |
| 3 | Split services | `payment-service`, `notification-service`, Kafka, top-up saga | [Service boundaries](/en/posts/microservices-ranh-gioi-service) |
| 4 | The edge | `gateway` (JWT, rate limit), `auth-service`, SSE endpoint | [Gateway](/en/posts/spring-cloud-config-discovery-gateway) |
| 5 | Operate | Docker Compose, CI, logs, metrics, tracing, k6 load test | [Docker](/en/posts/docker-cho-spring-boot), [CI/CD](/en/posts/ci-cd-pipeline-cho-backend), [tracing](/en/posts/distributed-tracing-opentelemetry), [load testing](/en/posts/performance-test-load-stress-soak) |
| 6 (optional) | Buy now, pay later | `bnpl-service`: credit limit, installment schedule, due-installment job, merchant payout | [Distributed job scheduling](/en/posts/lap-lich-job-phan-tan-quartz-cluster), [reconciliation](/en/posts/thanh-toan-ipn-muon-va-doi-soat) |

Phase 3: a top-up crosses two services, so the shared transaction is gone and messages can arrive twice or late. Only then do saga and outbox have a reason to exist.

:::tradeoff[Split services from day one, or start with one service]{level=mid}
- **One service first**: less to run, a transaction handles consistency; the cost is a refactor when you split.
- **Several services from the start**: boundaries are guesses, every bug is mixed with network failures.
- MiniWallet takes the first path: the phase 3 refactor is the story to tell in interviews.
:::

:::pitfall[Standing up all five services on day one]{level=mid}
Weeks configuring Kafka and the gateway without one correct transfer, and no answer to "why split".
:::

## 4. Optional phase 6: buy now, pay later (BNPL)

**Key idea:** a wallet moves money the user **already has**; BNPL lets them buy **before having it**: the platform pays the merchant up front and collects in installments.

Optional, after phase 5: reuses the ledger, locks, idempotency, saga; adds a credit limit, an installment schedule, a collection job, an overdue state. A familiar example: Fundiin splits an order into 3 installments, no interest for the buyer, the merchant pays a fee (from general knowledge, not checked against Fundiin's documents).

```mermaid
sequenceDiagram
  participant U as Buyer
  participant M as Merchant
  participant B as bnpl-service
  participant W as wallet-service
  U->>M: Pay 900,000 VND with BNPL
  M->>B: Create order with Idempotency-Key
  B->>B: Hold credit limit, create 3 installments
  B->>W: Collect installment 1 from the buyer's wallet
  B->>W: Pay the merchant 900,000 VND minus the fee
  Note over B,W: A daily job collects installments 2 and 3 when due
```

| New piece | How | Posts reused |
| --- | --- | --- |
| Credit limit | Conditional update on `credit_line` | [Locking](/en/posts/optimistic-va-pessimistic-locking) |
| Installment schedule | The last installment takes the remainder | [BigDecimal](/en/posts/wrapper-bigdecimal-va-string) |
| Due-installment job | Daily; each installment debits the wallet once, even on rerun | [Distributed job scheduling](/en/posts/lap-lich-job-phan-tan-quartz-cluster), [idempotency](/en/posts/idempotency-trong-he-thong-phan-tan) |
| Overdue | State machine per installment; a late fee is its own ledger entry | [Ledger and history](/en/posts/dat-ve-may-bay-booking-ledger-lich-su) |
| Merchant payout, refunds | Saga: refund collected installments, cancel the rest, release the limit | [Saga, outbox](/en/posts/distributed-transaction-saga-2pc-outbox), [reconciliation](/en/posts/thanh-toan-ipn-muon-va-doi-soat) |

```mermaid
stateDiagram-v2
  [*] --> SCHEDULED
  SCHEDULED --> DUE: due date reached
  DUE --> PAID: wallet debit succeeded
  DUE --> OVERDUE: grace period passed
  OVERDUE --> PAID: paid with a late fee
  SCHEDULED --> CANCELLED: order cancelled
  PAID --> [*]
  CANCELLED --> [*]
```

::::deep[BNPL tables, splitting odd amounts and rerunning the collection job]
**Tables.** `credit_line(user_id, credit_limit, used, version)`, holding the limit with `UPDATE ... SET used = used + :x WHERE credit_limit - used >= :x`. `installment(order_id, seq, due_date, amount, status)`.

**Splitting odd amounts.** 1,000,000 VND divided by 3 is 333,333.33...; VND has no smaller unit. Store money as whole dong (`long`): the first two installments are 333,333 and the last takes the remainder, 333,334. Write a test: the installments always sum to the order price, for every price and every installment count.

**The due-installment job.** Each run picks installments with `status = 'DUE' AND due_date <= today`. For each one:

1. Call `wallet-service` to debit with the fixed key `installment-{id}`. On a rerun the wallet sees the old key and returns the old result, with no second debit.
2. `UPDATE installment SET status = 'PAID' WHERE id = ? AND status = 'DUE'`. Zero rows means another run already handled it; skip.
3. If the wallet lacks funds, the installment stays `DUE` and is retried next run; after the grace period it moves to `OVERDUE` and a late fee is recorded.

A job lock (Quartz cluster, ShedLock) only reduces duplicate runs. Preventing a double debit is the job of the key and the conditional update, because the job can still die halfway and run again.
::::

:::pitfall[Treating real BNPL as just another wallet feature]{level=mid}
Real BNPL is lending: a licensed legal entity, KYC, credit scoring, debt collection. A pet project uses fake money, a fixed limit, no real users.
:::

## 5. Where WebFlux is used, and where it is not

**Key idea:** WebFlux only in the `gateway` and the SSE endpoint; transactional business services use Spring MVC + virtual threads.

| Where | Choice | Why |
| --- | --- | --- |
| `gateway` | WebFlux | Spring Cloud Gateway runs on WebFlux; it only forwards and waits on I/O |
| SSE push | WebFlux | The server holds one HTTP connection open per user for a very long time |
| `wallet-service`, `payment-service` | MVC | JPA, JDBC are blocking; sequential code is easy to debug, [virtual threads](/en/posts/executorservice-va-virtual-thread) handle I/O waits |

:::pitfall[Using WebFlux for a service that calls blocking JPA]{level=senior}
Calling JPA inside a WebFlux handler blocks the event loop (the small group of threads serving every request); a few slow queries can stall the whole service. Moving the calls to a separate thread pool gives away most of the benefit.
:::

::::deep[The trade-off in detail: MVC + virtual threads versus WebFlux]
:::tradeoff[Spring MVC + virtual threads or WebFlux for business services]{level=senior}
- **MVC + virtual threads**: sequential code, JPA and `@Transactional` work as usual, readable stack traces. The cost is no built-in backpressure (a way for the receiver to tell the sender to slow down).
- **WebFlux**: few threads, backpressure, a good fit for streaming and long-lived connections. The cost is being reactive end to end (the DB driver too), with harder code and debugging.
- A service that is mostly transactions on a relational DB should use MVC.
:::
::::

## 6. The rules for working with agents

**Key idea:** type what you must explain in an interview, give boilerplate to the agent; then the agent plays the interviewer.

| You write by hand | An agent may write |
| --- | --- |
| Domain logic (`Money`, `Account`, `TransferService`) | `pom.xml` |
| Transaction boundaries: where they open, what they lock | Docker Compose |
| The SQL | The React UI |
| Tests that prove a race | Test data |

| Step | Do |
| --- | --- |
| 1. Write it | The core yourself, no pasting agent code |
| 2. Run it | Look at real tests, logs, SQL output |
| 3. Break it | Remove the lock, drop the index, watch it fail |
| 4. Explain aloud, 2 minutes | As if answering an interviewer |
| 5. Agent grills you | Paste the lab's three questions into the prompt below |

```text
You are a senior Java backend interviewer. Below is code that I wrote
myself for the MiniWallet project, plus the lab's three questions.
- Ask one question at a time and wait for my answer before the next.
- Push on any vague answer: "why", "what if two requests arrive at the
  same time", "what breaks if this line is removed".
- Do NOT write the solution and do NOT fix my code. Point at the
  suspicious line and ask; let me fix it myself.
- At the end: score each answer from 1 to 5 and name 2 things I should
  review.

Code:
<paste code>

Three questions:
<paste the three "Questions the agent asks you">
```

:::pitfall[Letting the agent write the core, then only reading it]{level=mid}
Feeling "I get it" while reading agent code is the most misleading feeling: you recognise the solution but cannot rebuild it when the question shifts. The test: close the file and rewrite `TransferService` on paper.
:::

## 7. How the labs work on the site

**Key idea:** every core post has a "Build it yourself" worksheet after its one-page summary, 30–45 minutes, a tick box per step.

It has: the task, what you write / what an agent helps with, 4–6 steps (no solution code), **what you should see**, one way to **break it**, three **questions the agent asks you** for the prompt in section 6.

## 8. Where to run it

**Key idea:** a laptop with Docker Compose; the full system needs roughly 6–8 GB of RAM (an **estimate**, not measured).

| Stage | Needs |
| --- | --- |
| Phase 0 | JDK 21 and Maven |
| Phases 1–2 | Add PostgreSQL and Redis |
| Phase 3 onwards | Add Kafka and more JVMs; RAM grows from here |
| Small VPS | Start only the part you are studying, as in phases 1–2 |

## Remember

- [ ] Can explain why a money transfer pulls in transactions, locks, idempotency, outbox, cache and messaging.
- [ ] Can list the six phases and say why services are split only in phase 3.
- [ ] Can say where WebFlux is used, where it is not, and why.
- [ ] Know the line between what you write and what agents write.
- [ ] Know the five steps of the loop for every lab.
- [ ] Can say how BNPL differs from a wallet, and how the due-installment job avoids a double debit.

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
