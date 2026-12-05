---
title: "The system design interview: a four-step process and clarifying requirements"
description: "What system design is and how it differs from architecture, what interviewers grade, four steps in 45 minutes, picking at most three functional requirements, turning non-functional requirements into numbers, and proving a design is good before writing code. With solutions for Tinder, DoorDash and Binance."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: concept
series: system-design
tags: [system-design, interview, requirements, non-functional-requirements, trade-off]
---

:::summary
```mermaid
flowchart LR
  A["1. Understand, fix the scope"] --> B["2. Estimate"]
  B --> C["3. High level: API, data model, diagram"]
  C --> D["4. Deep dive"]
  D -.->|"new findings"| C
```

- System design = problem solving + fundamentals; interviews start from scratch, real work is limited by time, money and people.
- Four steps: fix the scope → estimate → high-level design (API, data model, diagram) → deep dive.
- Functional requirements: pick **at most 3**, favouring those that solve the customer's pain and those that make money.
- Non-functional requirements need **numbers**: DAU, QPS, p99, % availability, storage, retention.
- Trap number one: jumping to solutions (Kafka, Redis, sharding) before knowing what problem you're solving.

**Read on if:** you have a 45-minute system design round coming up.
:::

::::sheet
### What interviewers score
System design = problem solving + fundamentals. The final design is just **evidence** for the four things being scored.

- Problem solving: clarify the question, analyse the options.
- Fundamentals: answer "why" with data structures, I/O, networking.
- Communication: lead, state assumptions aloud, take hints.
- Bonus: product sense, knowing which feature makes money.

### Four steps in 45 minutes
Follow **four fixed steps** so you don't get lost. There is no "final" design: the deep dive can force changes to the high-level design.

```mermaid
flowchart TD
  A["Understand, set scope: 5–8 min"] --> B["Estimate QPS, storage: 3–5 min"]
  B --> C["High level: API, data model, diagram: 10–15 min"]
  C --> D["Deep dive 1–2 hard parts: 15–20 min"]
  D -.->|"new findings"| C
  D --> E["Wrap up: bottlenecks, extensions"]
```

### Functional requirements: at most three
Real systems have dozens of FRs, but 45 minutes covers **at most three**. Write each FR as a sentence with **actor, activity, work object**.

| Filter question | Airbnb |
| --- | --- |
| Directly solves the customer's pain? | Search stays by location |
| Directly makes money? | Booking |
| Everything else | Say it is out of scope, later if time |

### NFRs need numbers
"Fast" and "stable" aren't requirements; "p99 < 200 ms at 10K QPS" is. Key NFRs are what **ruins the experience** or **blocks growth**.

| NFR | Question that yields a number |
| --- | --- |
| Performance | p99 in ms, how many QPS? |
| Availability | 99.9% = ~8.8 hours down a year? |
| Reliability | Do errors lose money or data? |
| Scalability | Yearly growth, any flash sales? |

### Judging a design before code
**Necessary**: meets FRs, NFRs and constraints. **Sufficient**: mechanism-level evidence, found by asking "why" all the way down.

```text
Need: find values of X from 34 to 88
B+Tree: leaves are ordered
  find range start   O(log N)
  scan M entries     O(M)
  total              O(log N + M)
=> choosing a B-Tree index has a reason
```

### Remember
- State assumptions aloud and write them up to be corrected.
- Availability: it answers; reliability: it answers correctly.
- NFR priority changes with the system type and life stage.
- Confirm the scope with the interviewer.
### Interview points
- First ten minutes? → At most three FRs, NFR numbers, stated assumptions.
- API always 200 but double-charges? → Lacks reliability, not availability.
- NFR priority for an e-wallet? → Reliability, security first; social feeds favour availability.
### Common mistakes
- Opening with "we'll use Kafka and Redis" before understanding the problem.
- Justifying with "Netflix uses Cassandra" instead of the mechanism.
- Leaving NFRs as adjectives like "fast, stable", with no numbers.
::::

::::lab
**Task:** Write the requirements for MiniWallet's top-up (Phase 5, `wallet-service`, `POST /topups`), turn four of them into executable Given/When/Then tests.

**Write yourself:** the FR/NFR table with numbers, `api/TopUpController`, `TopUpAcceptanceTest` · **Agent may help with:** the `BANK_SETTLEMENT` account, the `IntegrationTest` skeleton, the percentile helper.

1. Write `docs/topup-requirements.md`: three FRs (credit the exact amount, a retry with the same key credits once, limits 1,000–50,000,000) and NFRs with numbers.
2. Write `POST /topups` calling `IdempotentTransferHandler`, moving money from `BANK_SETTLEMENT` to the wallet; outside the limits return `400`.
3. Write `TopUpAcceptanceTest`: one test per FR, `@DisplayName` is the Given/When/Then sentence.
4. Add NFR-1: 20 threads send 400 top-ups, assert p95 < 300 ms and 0 errors.
5. Run `mvn -pl wallet-service test -Dtest=TopUpAcceptanceTest`, each requirement prints one line.

### What you should see
```text
FR-1 -> 201 balance=500000.00
FR-2 -> retry 201 balance=500000.00 transfers=1
FR-3 -> amount 0: 400, amount 60000000: 400, balance=0.00
NFR-1 -> 400 top-ups, 20 clients: p50=56 ms p95=90 ms errors=0 (limit p95 < 300 ms)
Tests run: 4, Failures: 0, Errors: 0, Skipped: 0
```

### Break it
Write a test for "top-up must be fast": there is nothing to assert, the same 90 ms is fast to one person and slow to another. With a number, changing the number changes the verdict: `-Dp95.limit.ms=50` turns the test red with `p95 95 ms >= 50 ms`.

### Questions the agent asks you
- Where is p95 < 300 ms measured, with how many clients? Why not the average?
- All 400 top-ups debit `BANK_SETTLEMENT`: where does it choke as load grows?
- Which NFR can't be tested in JUnit? How do you check it?
::::

## 1. The problem

The prompt: "design Airbnb". The candidate immediately draws Kafka, Redis and sharding by `user_id`. At minute 30 the interviewer asks "is this read-heavy or write-heavy?" and the candidate doesn't know.

## 2. Key idea

Like a doctor's visit: symptoms first, prescription later. Interviewers score **problem solving**, **fundamentals** (answering "why" with data structures, I/O, networking), **communication**, and a bonus for **product thinking**; the final design is just the evidence.

| Step | What to do | Time |
| --- | --- | --- |
| 1. Understand the problem | FRs (at most 3), NFRs with numbers, assumptions, out of scope | 5–8 min |
| 2. Estimate | read/write QPS, storage, bandwidth | 3–5 min |
| 3. High-level design | API, data model, block diagram | 10–15 min |
| 4. Deep dive | 1–2 hard parts: storage, concurrency, hot keys, failures | 15–20 min |
| Wrap up | remaining bottlenecks, how to extend | 2–3 min |

Separate **assumptions** from **facts** and say them out loud.

### 2.1 Functional requirements: pick at most three

In 45 minutes you can solve three FRs. Two filtering questions: which feature **directly solves the customer's problem** (Airbnb: search stays by location), and which **makes money** (booking). Write each with **actor, activity, work object**: "a patient books an appointment with a doctor": a complete sentence reveals entities for the data model and endpoints for the API.

### 2.2 Non-functional requirements: adjectives into numbers

"Fast" and "stable" aren't requirements; "p99 < 200 ms at 10K QPS" is. The key NFRs are what **breaks the experience** or **blocks growth**.

| System | Top NFRs | Not prioritised when |
| --- | --- | --- |
| Money, exchanges | reliability, security | availability when data might be wrong: stop rather than be wrong |
| Social feeds | availability, latency | instant consistency |
| Early-stage startup | feature speed, cost | distant scalability |

**Availability** asks "is it answering?"; **reliability** asks "is it doing the right thing?".

## 3. Worked example: NFRs for a homestay booking system

```text
50 million users, 5 million DAU, 10 searches per user per day
  → 50 million searches/day ≈ 600 QPS average, peak ×5 ≈ 3K QPS
Bookings 200K/day ≈ 2–3 TPS, but a night must NEVER be sold twice
Search: p99 < 300 ms; prices a few seconds stale are fine (eventual consistency)
Availability: search 99.95%, booking 99.9% (better to error than to book wrong)
Keep booking history 7 years (accounting); images in object storage
```

One system has **two sets of NFRs**: the read path is fast and tolerates staleness, the write path is slower but correct.

::::deep[Evaluating a design before writing code]
- **Necessary**: it meets the FRs, NFRs and constraints (timeline, cost, team skills).
- **Sufficient**: mechanism-level evidence for each choice, found by asking "why" all the way down. "Find values X from 34 to 88": a B+Tree keeps leaves ordered, finds the start in O(log N) and scans M elements, so choosing a B-Tree index is justified.
- **Not evidence**: "Netflix uses Cassandra so we will". Evidence is: "write-heavy, key-based access, eventual consistency is fine, so an LSM tree's sequential writes fit better than a B-Tree".
- **Scalability**: at 10x load, what breaks first.
- **Commonly forgotten FR questions**: which query runs most (it drives indexes, caching, partitioning); in-house or SaaS (tenant isolation); is realtime needed; what if two people book the same room; can notifications be lost or duplicated.
::::

## 4. Working with AI

**Delegate to AI:** playing an interviewer who pushes back, checking your estimates, listing clarifying questions for a prompt.

**Check a design (yours or AI-drafted):**

- [ ] At most three FRs, each with actor, activity and object.
- [ ] Every NFR has a number; read and write paths have their own NFRs.
- [ ] Every component (cache, broker, shard) is justified by an FR/NFR, not "company X uses it".
- [ ] At least one deep dive into the hardest part (concurrency, hot keys, failures).

## 5. Exercises

### Exercise 1: FRs for a dating app

List the FRs of a Tinder-style dating app, then pick three worth solving in 45 minutes. What deserves a deep dive?

::::deep[Solution to Exercise 1]
- Full FRs: profiles (photos, age, interests); a profile feed by location and filters; swipe like or pass, mutual likes become a match; messaging after a match; paid plans.
- Pick three: **location-based feed** (solves "find people near me"), **swipe and match** (the product's core), **paid plans** (revenue). Leave chat out of scope: it's a whole design problem of its own.
- Deep dive: the feed needs a spatial index (geohash, quadtree, PostGIS) and must exclude already-swiped profiles (a big set per user, maybe a Bloom filter); matching must catch two likes arriving almost simultaneously.
::::

### Exercise 2: NFRs for an exchange versus food delivery

Find NFRs with numbers for (a) a DoorDash-style food delivery service and (b) a Binance-style exchange. Why do their priorities differ?

::::deep[Solution to Exercise 2]
- **(a) Food delivery**: load piles into meal times, 5–10x off-peak; 10 million orders/day, peak ~1,000 orders/second. Driver locations every 4 seconds from 500K online drivers is ~125K writes/second: the heaviest part. Ordering 99.95%; restaurant search p99 < 300 ms; an order is never assigned to two drivers.
- **(b) Exchange**: matching must be exactly right, nothing lost or duplicated (one sequential matcher per pair, an event log); security first; order-book updates p99 < 100 ms; 99.99% availability, but if data looks wrong, **stop matching**.
- The difference: in (b) correctness beats availability. Food delivery can reassign a driver; an exchange can't match wrongly and fix it later.
::::

## Summary

- Four steps: scope, estimate, high-level design, deep dive.
- At most three FRs: the one that solves customer pain and the one that makes money.
- NFRs need numbers; read and write paths often have different NFRs.
- Availability isn't reliability; NFR order depends on the kind of system.
- Understand the problem before picking technology; evidence is mechanism, not brand names.

Further reading: [Scalability, performance and availability principles](/en/posts/nguyen-tac-scalability-performance-availability).

## Useful phrases for interviews

- "Before I draw anything, let me clarify the requirements."
- "I'll limit the scope to three functional requirements: search, booking and payment."
- "Chat is out of scope for this session, unless you'd like me to cover it."
- "Let me write down my assumptions so you can correct me."
- "When you say fast, would p99 under 200 milliseconds be the right target?"
- "The read path and the write path have different non-functional requirements."
- "For payments, reliability matters more than availability: I'd rather return an error than charge twice."
- "The reason I chose a B-Tree index is the range query: it's O(log N plus M)."
- "Which component would you like me to deep dive into?"
- "To wrap up, the main remaining bottleneck is writes to the location table."
