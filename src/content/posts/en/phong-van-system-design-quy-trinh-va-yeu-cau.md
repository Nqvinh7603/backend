---
title: "The system design interview: a four-step process and clarifying requirements"
description: "The prompt is design Airbnb and you have 45 minutes. What to ask in the first ten, how to turn fast into a number, how to spend the rest, and how to answer why did you pick this. With solutions for Tinder, DoorDash and Binance."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: concept
series: system-design
tags: [system-design, interview, requirements, non-functional-requirements, trade-off]
---

:::summary
Spend roughly the first ten minutes asking: settle on at most three features, get a number for each requirement, and say your assumptions out loud. With those in hand, the estimate, the diagram and the one or two deep dives all have something to stand on. Drawing Kafka and Redis before asking anything is the most common mistake.
:::

::::sheet
### What a system design interview scores
The interview tests problem solving and fundamentals. The design is only evidence for these four things.

- Problem solving: clarify the question, compare the options.
- Fundamentals: answer "why" with data structures, I/O, networking.
- Communication: lead, state assumptions aloud, take hints.
- Bonus: product sense, knowing which feature makes money.

### Four steps of a 45-minute system design interview
Follow four fixed steps so you don't get lost. If the deep dive finds a problem, go back and change the high-level design.

```mermaid
flowchart TD
  A["Understand, set scope: 5–8 min"] --> B["Estimate QPS, storage: 3–5 min"]
  B --> C["High level: API, data model, diagram: 10–15 min"]
  C --> D["Deep dive 1–2 hard parts: 15–20 min"]
  D -.->|"new findings"| C
  D --> E["Wrap up: bottlenecks, extensions"]
```

### Choose at most three functional requirements
Real systems have dozens of **functional requirements** (FRs), but 45 minutes is enough for three. Write each FR as a sentence that says who does what, to what.

| Filter question | Airbnb |
| --- | --- |
| Directly solves the customer's problem? | Search stays by location |
| Directly makes money? | Booking |
| Everything else | Say it is out of scope, later if time |

### Write non-functional requirements with numbers
A **non-functional requirement** (NFR) must be measurable: "fast" isn't, "p99 < 200 ms at 10K QPS" is. Prioritise NFRs that would otherwise drive users away or block growth.

| NFR | Question that yields a number |
| --- | --- |
| Performance | p99 in ms, how many QPS? |
| Availability | Is 99.9% (~8.8 hours down a year) enough? |
| Reliability | Do errors lose money, and how much data? |
| Scalability | Yearly growth, any flash sales? |

### Judge a system design before writing code
The design has to meet the FRs, the NFRs and the constraints. Then prove it works by explaining the mechanism, found by asking "why" repeatedly.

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
- **Availability** means it answers, **reliability** means it answers correctly.
- NFR priority changes with the system type and product stage.
- Confirm the scope with the interviewer.
### Interview points
- What happens in the first ten minutes? → Settle three FRs, get NFR numbers, state assumptions.
- What does an API that returns 200 but double-charges lack? → Reliability, not availability.
- Which NFRs come first for an e-wallet? → Reliability and security; social networks favour availability.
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

The prompt is "design Airbnb". The candidate picks up the pen and starts drawing: Kafka in the middle, Redis on the left, a database sharded by `user_id`. At minute 30 the interviewer asks a simple question: "is this system read-heavy or write-heavy?" The candidate looks at the board and has no answer, because they never asked.

The diagram might even work. But interviewers look at it to judge other things: whether you clarified the question before solving it, whether you have a reason for each box, whether you can take a hint and change direction. Skip the questions and there is nowhere left to show any of that.

## Clarify functional requirements in the first ten minutes

Use the first ten minutes only for questions. The real Airbnb has dozens of features, and 45 minutes is enough to do three of them properly. I filter with two questions: which feature solves the customer's actual problem, and which one brings in money. Here that means searching for a place by location, and booking it. Say out loud that chat and reviews are out of scope, that you'll come back if there's time, and ask whether that works for them. If they disagree now, you lose a minute. If you find out at minute 30, there is no time to start over.

Write each feature as a sentence with who, does what, to what: "a guest books a room from night A to night B". A sentence like that already contains the tables (guest, room, night) and most of the endpoint, so you won't have to start from nothing later.

When you guess something, say that it's a guess and write it in a corner of the board: "I'm assuming a hundred reads per write." If it's wrong they will correct you right away. Two questions are often forgotten and matter a lot: which query runs most often, and what happens when two people book the same room.

## Put numbers on non-functional requirements

Nobody can design for "the system must be fast and stable". For Airbnb, a few questions get you to something like this:

```text
50 million users, 5 million DAU, 10 searches per user per day
  → 50 million searches/day ≈ 600 QPS average, peak ×5 ≈ 3K QPS
Bookings 200K/day ≈ 2–3 TPS, but a night must NEVER be sold twice
Search: p99 < 300 ms; prices a few seconds stale are fine (eventual consistency)
Availability: search 99.95%, booking 99.9% (better to error than to book wrong)
Keep booking history 7 years (accounting); images in object storage
```

Read it again and you'll see two very different sets of requirements inside one system. Search is frequent and may be a few seconds old, so caches and read replicas are both fine. Booking is only two or three per second but none of them may be wrong, so an ordinary database with a transaction fits well, and returning an error beats selling one night twice. With these numbers on the board, there is no reason yet to use the Kafka from that first diagram.

Many people mix up availability and reliability at this point. Availability asks whether the system answers, reliability asks whether the answer is right. An API that always returns 200 but sometimes charges twice has high availability and poor reliability. A wallet has to put correctness first. A social network puts being reachable first.

## Split the time: estimation, high-level design, deep dive

```mermaid
flowchart LR
  A["1. Understand, fix the scope"] --> B["2. Estimate"]
  B --> C["3. High level: API, data model, diagram"]
  C --> D["4. Deep dive"]
  D -.->|"new findings"| C
```

The estimate should take 3 to 5 minutes, and the right order of magnitude is enough ([here is how to do it quickly](https://steelreed.com/en/posts/uoc-luong-back-of-the-envelope/)). Then come 10 to 15 minutes for the API, the tables and the block diagram, walking one full path from the guest pressing search to a finished booking.

The longest part, 15 to 20 minutes, goes into one or two hard spots. Ask which one they want. If they leave it to you, take the spot most likely to break, which here is two people booking the same night. If digging shows that the diagram was wrong, fix it in front of them; that's what the arrow going back is for. Keep two minutes at the end to say which component is overloaded first when the load grows ten times.

## Justify a technology choice by how it works inside

"Netflix uses Cassandra too" is a weak answer, because you don't have Netflix's load. Answer with how the technology works inside. Say you need rooms priced from 34 to 88 dollars: a B-Tree index keeps values in order, so the database jumps to 34 and reads straight through to 88. That is reason enough to choose a B-Tree. The reason for Cassandra would be heavy writes, reads by key, and data that may be slightly behind.

If you can't explain a technology that way yet, keep it off the board, because that tends to be exactly what the interviewer asks about. When you practise at home, you can have an AI give you a prompt and ask "why" after every choice, while you time yourself for the full 45 minutes.

## Exercises

### Exercise 1: Choose functional requirements for a dating app

List the features of a Tinder-style app, then choose three that are worth doing in 45 minutes. What deserves a deep dive?

::::deep[Solution to Exercise 1]
The full list: profiles (photos, age, interests), a feed of profiles by location and filters, swiping to like or pass, a match when both like each other, messaging after a match, and paid plans.

The three to pick are the location feed (people open the app to find someone nearby), swiping and matching (the core of the product), and paid plans (the money). Leave chat out, because it is a whole question of its own.

Go deep on the feed: it needs a spatial index (geohash, quadtree or PostGIS) and has to skip profiles already swiped, which is a very large set per person, so a Bloom filter may help. Matching is worth a look too, because it has to catch two likes arriving almost at the same moment.
::::

### Exercise 2: Write NFRs with numbers for food delivery and an exchange

Write requirements with numbers for (a) a DoorDash-style delivery service and (b) a Binance-style exchange. Why is the order of priorities different?

::::deep[Solution to Exercise 2]
(a) Load piles up at meal times, 5 to 10 times the quiet hours. With 10 million orders a day the peak is about 1,000 orders/s. The heaviest part is driver locations: 500,000 drivers online, one update every 4 seconds, which makes 125,000 writes/s. Ordering needs 99.95%, restaurant search a p99 under 300 ms, and one order must never go to two drivers.

(b) Matching has to be exactly right, with nothing lost or duplicated, usually done with one sequential matcher per pair and a log of every event. Security comes first. Order book updates have a p99 under 100 ms and availability is 99.99%, but when the data looks wrong, matching stops.

If a delivery is assigned badly you can assign another driver. A wrong trade on an exchange is very hard to undo, so correctness ranks above availability.
::::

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
