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

Vibe-coding with agents gives you a working product, and then in the interview you cannot explain your own code. This post introduces MiniWallet, the e-wallet project that every hands-on lab on this site builds on. It is a **plan**: no code exists yet, so there are no measurements here.

:::summary
- One project that grows with the roadmap; each core post adds one piece, 30–45 minutes of work.
- An e-wallet, because money transfers force transactions, locking, idempotency, outbox, cache and messaging.
- Six phases: plain Java → one service → reliable → split services → gateway and auth → operate.
- Optional phase 6: **buy now, pay later** (BNPL, like Fundiin). Reuses the ledger, locks and idempotency; adds a credit limit, an installment schedule and a collection job.
- Start with **one** service; split only in phase 3, so you can answer "why split, what got harder".
- Business services use Spring MVC + virtual threads; WebFlux only in the gateway and the SSE push endpoint.
- Trap #1: letting an agent write the core and only reading it. Type the core yourself; the agent writes boilerplate and grills you.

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

**Key idea:** a project that grows forces you to live with your earlier decisions, which separate demos never do. A money transfer alone pulls in most of the important backend mechanisms:

- Two concurrent transfers must not lose money: [isolation and locking](/en/posts/transaction-isolation-locking), [optimistic and pessimistic](/en/posts/optimistic-va-pessimistic-locking).
- The client resends after a timeout, with no double debit: [idempotency](/en/posts/idempotency-trong-he-thong-phan-tan).
- After the DB write, other services must hear about it, with no lost events: [saga, 2PC, outbox](/en/posts/distributed-transaction-saga-2pc-outbox).
- Reading the balance fast without being wrong: [cache-aside](/en/posts/cache-aside-va-invalidation).
- The bank calls back late or twice: [late IPN and reconciliation](/en/posts/thanh-toan-ipn-muon-va-doi-soat).

## 2. Target architecture

**Key idea:** at the end of phase 5 there is a React UI, one gateway, four services, plus PostgreSQL, Redis and Kafka. This is the destination, not the starting point.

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

| Service | Responsibility | Tech | What you learn |
| --- | --- | --- | --- |
| `wallet-service` | Accounts, balance, transfers, history | Spring MVC, JPA, Flyway, PostgreSQL, Redis | Transactions, locks, idempotency, outbox, cache |
| `payment-service` | Top-up through a fake bank gateway | Spring MVC, Kafka | Late and duplicate IPN, saga |
| `notification-service` | Consumes events, tells the user | Kafka consumer, SSE on WebFlux | A consumer that survives duplicates, pushing data to the browser |
| `gateway` | Front door: routing, JWT, rate limit | Spring Cloud Gateway (WebFlux) | Routing and filtering at the edge |
| `auth-service` | Login, issues JWTs | Spring Security | [JWT](/en/posts/spring-security-rest-jwt-resource-server) |

Every service runs Spring Boot 4 on Java 21. The UI is React (Vite), mostly written by an agent.

::::deep[The three core tables of wallet-service]
- `account(id, owner, balance, version)`: the `version` column is for optimistic locking.
- `ledger_entry(id, account_id, amount, transfer_id, created_at)`: the ledger. Every change in money is a new row; old rows are never updated.
- `transfer(id, from_account, to_account, amount, status, created_at)`: one transfer and its status.
::::

## 3. Six phases, and why the split waits until phase 3

**Key idea:** each phase has one goal and exercises one group of posts. The first three phases have **one** service; the split comes in phase 3 so you see for yourself what gets harder.

| Phase | Goal | What you build | Posts exercised |
| --- | --- | --- | --- |
| 0 | A correct money model | `wallet-core`: `Money`, `Account`, `LedgerEntry`, an in-memory `TransferService` | [BigDecimal](/en/posts/wrapper-bigdecimal-va-string), [JUnit 5](/en/posts/unit-test-junit-5-va-mockito) |
| 1 | One real service with a DB | `wallet-service`: REST for accounts, balance, transfers, history | [Locking](/en/posts/transaction-isolation-locking), [Testcontainers](/en/posts/test-spring-boot-slice-va-testcontainers) |
| 2 | Reliable under retries | `Idempotency-Key`, outbox table, Redis cache, rate limit | [Rate limiting](/en/posts/rate-limiting-thuat-toan-va-redis) |
| 3 | Split services | `payment-service`, `notification-service`, Kafka, top-up saga | [Service boundaries](/en/posts/microservices-ranh-gioi-service) |
| 4 | The edge | `gateway` (JWT, rate limit), `auth-service`, SSE endpoint | [Gateway](/en/posts/spring-cloud-config-discovery-gateway) |
| 5 | Operate | Docker Compose, CI, logs, metrics, tracing, k6 load test | [Docker](/en/posts/docker-cho-spring-boot), [CI/CD](/en/posts/ci-cd-pipeline-cho-backend), [tracing](/en/posts/distributed-tracing-opentelemetry), [load testing](/en/posts/performance-test-load-stress-soak) |
| 6 (optional) | Buy now, pay later | `bnpl-service`: credit limit, installment schedule, due-installment job, merchant payout | [Distributed job scheduling](/en/posts/lap-lich-job-phan-tan-quartz-cluster), [reconciliation](/en/posts/thanh-toan-ipn-muon-va-doi-soat) |

What gets harder in phase 3: a top-up crosses two services, so there is no shared transaction, and messages can arrive twice or late. Only then do saga and outbox have a reason to exist.

:::tradeoff[Split services from day one, or start with one service]{level=mid}
- **One service first**: less to run, and a transaction takes care of consistency. The cost is a refactor when you split.
- **Several services from the start**: matches the target architecture right away. The cost is that boundaries are guesses, and every bug is mixed with network failures.
- MiniWallet takes the first path: the phase 3 refactor is the story to tell in interviews.
:::

:::pitfall[Standing up all five services on day one]{level=mid}
You spend weeks configuring Kafka and the gateway without one correct transfer. You also cannot answer "why split", because you never saw the system before it was split.
:::

## 4. Optional phase 6: buy now, pay later (BNPL)

**Key idea:** a wallet only moves money the user **already has**. BNPL lets the user buy **before having the money**: the platform pays the merchant up front and collects from the user in installments. This phase is optional and comes after phase 5. It reuses the ledger, locks, idempotency and saga, and adds four new pieces: a credit limit, an installment schedule, a collection job and an overdue state.

Fundiin is a well-known example in Vietnam: an order split into 3 installments, no interest for the buyer, a fee paid by the merchant. This description is from general knowledge and has not been checked against Fundiin's own documents.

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
| Credit limit | `credit_line(user_id, credit_limit, used, version)`; hold the limit with `UPDATE ... SET used = used + :x WHERE credit_limit - used >= :x` | [Locking](/en/posts/optimistic-va-pessimistic-locking) |
| Installment schedule | `installment(order_id, seq, due_date, amount, status)`; the last installment takes the remainder | [BigDecimal](/en/posts/wrapper-bigdecimal-va-string) |
| Due-installment job | Runs daily; each installment debits the wallet only once, even if the job reruns | [Distributed job scheduling](/en/posts/lap-lich-job-phan-tan-quartz-cluster), [idempotency](/en/posts/idempotency-trong-he-thong-phan-tan) |
| Overdue | A state machine per installment; a late fee is its own ledger entry | [Ledger and history](/en/posts/dat-ve-may-bay-booking-ledger-lich-su) |
| Merchant payout, refunds | Saga: cancelling refunds the collected installments, cancels the rest, releases the limit | [Saga, outbox](/en/posts/distributed-transaction-saga-2pc-outbox), [reconciliation](/en/posts/thanh-toan-ipn-muon-va-doi-soat) |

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

::::deep[Splitting odd amounts and rerunning the collection job]
**Splitting odd amounts.** 1,000,000 VND divided by 3 is 333,333.33...; VND has no smaller unit. Store money as whole dong (`long`): the first two installments are 333,333 and the last takes the remainder, 333,334. Write a test: the installments always sum to the order price, for every price and every installment count.

**The due-installment job.** Each run picks installments with `status = 'DUE' AND due_date <= today`. For each one:

1. Call `wallet-service` to debit with the fixed key `installment-{id}`. On a rerun the wallet sees the old key and returns the old result, with no second debit.
2. `UPDATE installment SET status = 'PAID' WHERE id = ? AND status = 'DUE'`. Zero rows means another run already handled it; skip.
3. If the wallet lacks funds, the installment stays `DUE` and is retried next run; after the grace period it moves to `OVERDUE` and a late fee is recorded.

A job lock (Quartz cluster, ShedLock) only reduces duplicate runs. Preventing a double debit is the job of the key and the conditional update, because the job can still die halfway and run again.
::::

:::pitfall[Treating real BNPL as just another wallet feature]{level=mid}
Real BNPL is lending: it needs a licensed legal entity, identity checks (KYC), credit scoring and debt collection. In a pet project, use fake money and a fixed limit, and take no real users.
:::

## 5. Where WebFlux is used, and where it is not

**Key idea:** WebFlux lives in the `gateway` and the SSE push endpoint. Transactional business services use Spring MVC + virtual threads. Being able to say why is the interview answer.

- **`gateway`**: Spring Cloud Gateway runs on WebFlux; it only forwards requests and waits on I/O.
- **SSE push** (Server-Sent Events: the server keeps one HTTP connection open and pushes events to the browser): every user holds a connection for a very long time.
- **`wallet-service`, `payment-service`**: JPA and JDBC are blocking. Spring MVC keeps the code sequential and easy to debug; [virtual threads](/en/posts/executorservice-va-virtual-thread) handle many requests waiting on I/O.

:::pitfall[Using WebFlux for a service that calls blocking JPA]{level=senior}
Calling JPA inside a WebFlux handler blocks the event loop, the small group of threads serving every request; a few slow queries can stall the whole service. Moving the calls to a separate thread pool gives away most of the benefit.
:::

::::deep[The trade-off in detail: MVC + virtual threads versus WebFlux]
:::tradeoff[Spring MVC + virtual threads or WebFlux for business services]{level=senior}
- **MVC + virtual threads**: sequential code, JPA and `@Transactional` work as usual, readable stack traces. The cost is no built-in backpressure (a way for the receiver to tell the sender to slow down).
- **WebFlux**: few threads, backpressure, a good fit for streaming and long-lived connections. The cost is being reactive end to end (the DB driver too), with harder code and debugging.
- A service that is mostly transactions on a relational DB should use MVC.
:::
::::

## 6. The rules for working with agents

**Key idea:** whatever you must explain in an interview, you type yourself; boilerplate goes to the agent. After that the agent plays the interviewer, not the ghostwriter.

| You write by hand | An agent may write |
| --- | --- |
| Domain logic (`Money`, `Account`, `TransferService`) | `pom.xml` |
| Transaction boundaries: where they open, what they lock | Docker Compose |
| The SQL | The React UI |
| Tests that prove a race | Test data |

The loop for every lab:

1. **Write** the core yourself; no pasting code from an agent.
2. **Run it** and look at real results: tests, logs, SQL output.
3. **Break it on purpose**: remove the lock, drop the index, watch how it fails.
4. **Explain it out loud for 2 minutes**, as if answering an interviewer.
5. **Paste the lab's three questions** to an agent and let it grill you.

A ready-to-paste prompt for step 5:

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
Reading an agent's code and feeling "I get it" is the most misleading feeling: you recognise a correct solution but cannot rebuild it when the question changes slightly. The test: close the file and rewrite `TransferService` on paper.
:::

## 7. How the labs work on the site

**Key idea:** every core post has a "Build it yourself" worksheet at the end of its one-page summary, with a tick box per step. Each takes 30–45 minutes.

A worksheet has: the task, what you write and what an agent may help with, 4–6 steps (no solution code), **what you should see**, one way to **break it**, and three **questions the agent asks you** to paste into the prompt from section 6.

## 8. Where to run it

**Key idea:** on a laptop with Docker Compose. The full system needs roughly 6–8 GB of RAM; this is an **estimate**, not a measurement. On a small VPS, run fewer services.

- **Phase 0**: JDK 21 and Maven are enough.
- **Phases 1–2**: add PostgreSQL and Redis.
- **Phase 3 onwards**: add Kafka and more JVMs; RAM grows from here.
- **Small VPS**: start only the part you are studying, as in phases 1–2.

## Remember

- Can explain why a money transfer pulls in transactions, locks, idempotency, outbox, cache and messaging.
- Can list the six phases and say why services are split only in phase 3.
- Can say where WebFlux is used, where it is not, and why.
- Know the line between what you write and what agents write, and the five steps of the loop.
- Can say how BNPL differs from a wallet, and how the due-installment job avoids a double debit.

## Interview questions

### Mid

:::interview[Why did you pick an e-wallet as your pet project?]{level=mid}
**Because a money transfer is small but cannot be wrong, so it forces me to get transactions, locking, idempotency, outbox, cache and messaging right.**

Ordinary CRUD can be slightly wrong and still "work". With money, two concurrent transfers or one resent request shift the balance immediately, and the ledger (`ledger_entry`) gives me a way to check: the sum of the entries must match the balance.
:::

:::interview[Why not microservices from day one?]{level=mid}
**Because at the start I don't understand the domain well enough to draw boundaries, and splitting early only trades function calls for network calls that can fail.**

The plan keeps only `wallet-service` for the first three phases, with a transfer inside one transaction. Phase 3 splits out `payment-service` and `notification-service`. The cost then becomes visible: no shared transaction, so saga and outbox are needed, and messages can be duplicated or late. How to draw the boundaries is in [service boundaries](/en/posts/microservices-ranh-gioi-service).
:::

:::interview[Two transfers leave the same account at the same time. How do you avoid losing money?]{level=mid}
**Lock the account rows inside the transaction: optimistically with the `version` column, or pessimistically with `SELECT ... FOR UPDATE`, and always lock the two accounts in the same order.**

Without a lock, both transactions read the old balance and overwrite each other (a lost update). Optimistic locking fits low contention; the loser retries. Pessimistic locking fits high contention. Locking in id order keeps A→B and B→A from deadlocking. Details are in [optimistic and pessimistic locking](/en/posts/optimistic-va-pessimistic-locking).
:::

:::interview[Which parts of the project did you write, and which did AI write?]{level=mid}
**I write the domain logic, the transaction boundaries, the SQL and the tests that prove a race; an agent writes `pom.xml`, Docker Compose, the React UI and test data.**

The line is: if I have to explain it, I type it. After each part I break the code on purpose to see how it fails, then have an agent act as an interviewer and question me, without letting it write the solution.
:::

:::interview[How do you split a 1,000,000 VND order into 3 installments correctly?]{level=mid}
**Store money as whole dong, give the first installments the integer part of the division and the last one the remainder, so the installments always sum to the order price.**

That gives 333,333 + 333,333 + 333,334. Using `double` and rounding each installment loses 1 dong per order, which adds up to a ledger mismatch across millions of orders. The remainder can go to the first or the last installment; what matters is one fixed rule and a test that checks the sum.
:::

### Senior

:::interview[How do you make a transfer safe to retry?]{level=senior}
**The client sends an `Idempotency-Key` header; the server stores the key under a unique constraint in the same transaction as the transfer, and a request with a repeated key gets the stored result back.**

- The client generates the key once per transfer intent and reuses it on every retry.
- The unique constraint lets the database, not the code, stop two requests running in parallel.
- The key and the ledger entries are written in one transaction: there is no "money debited but key not saved" state.
- The same key with a different request body returns an error.

Details are in [idempotency](/en/posts/idempotency-trong-he-thong-phan-tan). For the bank's callback, their transaction id is the key; see [late IPN and reconciliation](/en/posts/thanh-toan-ipn-muon-va-doi-soat).
:::

:::interview[Where do you use WebFlux in the project, and why not everywhere?]{level=senior}
**In the gateway and the SSE endpoint, because those hold many connections that only wait on I/O. Business services use Spring MVC + virtual threads because JPA and JDBC are blocking.**

The gateway only forwards and SSE keeps connections open for a long time: non-blocking clearly pays off there. In the transfer service the core is the transaction; bringing in WebFlux means moving the whole data access layer to reactive, with harder code while the bottleneck is still the database. Virtual threads already solve "many requests waiting on I/O" and keep the code sequential.
:::

:::interview[The due-installment job runs twice. How do you avoid debiting twice?]{level=senior}
**Each installment has a fixed idempotency key (`installment-{id}`) sent with the wallet debit, and its status changes only through a conditional update `WHERE status = 'DUE'`.**

- The key comes from the installment id, not a random value, so every rerun uses the same key.
- The wallet stores the key under a unique constraint: the second debit gets the old result back.
- When two runs update the same installment, the loser updates zero rows and skips.
- A job lock with Quartz cluster or ShedLock only reduces duplicate runs; it does not replace the two points above, because the job can die between the debit and the update.

Details are in [distributed job scheduling](/en/posts/lap-lich-job-phan-tan-quartz-cluster).
:::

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
