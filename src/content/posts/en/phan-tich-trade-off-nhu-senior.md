---
title: "Analysing trade-offs like a senior: ideality, sweet spots, coupling and separation"
description: "Two seniors argue over Redis or a read replica for three meetings, and one index turns out to be enough. How to agree on what matters before comparing options, count the price as well as the benefit, and see when a redesign removes the choice."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [trade-off, triz, cqrs, sidecar-pattern, boring-technology]
---

> **Problem solving and trade-offs** series: [1. Problem solving](/en/posts/giai-quyet-van-de-va-trade-off) · **2. Analysing trade-offs**

:::summary
Design arguments drag on because each person cares most about something different and nobody says so. Agree on the three things that matter most, in order, before comparing options, and count money, effort and harm as well as benefits. Sometimes pulling apart two things that are stuck together removes the trade-off, but the separation has a price of its own.
:::

::::sheet
### Agree on priority criteria for the context
Whether an option is good depends on the context. Before scoring, agree with the person responsible on the three most important criteria and their order.

| Context | Priority criteria |
| --- | --- |
| Startup seeking product-market fit | Feature speed, cost |
| Bank, large enterprise | Reliability, security, compliance |
| B2C with many users | Performance, reliability |

### Trade-offs between attributes and between options
A trade-off can be between two quality attributes or between two concrete options. When you pick a technology, say which attribute you put first.

- Attributes include security vs performance, consistency vs availability.
- Options include SQL vs NoSQL, monolith vs microservices.
- Say "we need throughput and replay, so I chose Kafka".
- Don't just say "I chose Kafka".

### Scoring options with ideality (TRIZ)
**Ideality** divides the benefits by resources plus harm, so you have to count the costs too. Options that cost almost nothing often score highest.

```text
Ideality = Σ Benefits
         / (Σ Resources + Σ Harmful effects)

Lifts overloaded at rush hour:
  Add a lift: big benefit, big cost
  Stagger start times: denominator ~0, wins
```

### Pick a sweet spot or redesign
When improving one side hurts the other, you can pick a reasonable middle, called the **sweet spot**. The other way is to redesign so the trade-off goes away.

```mermaid
flowchart TD
  A{"Cache: freshness vs DB load"} -->|"Pick a point"| B["60-second TTL"]
  A -->|"Redesign"| C["CDC reads binlog/WAL"]
  C --> D["Near-instant invalidation"]
  B --> E["ADR: reason, review trigger"]
  D --> E
```

### Remove coupling to reduce trade-offs
Many trade-offs exist because two jobs that should be independent depend on each other, which is called **coupling**. Separate them and each side can be optimised on its own.

| Separate by | Software example |
| --- | --- |
| Time | Feature flags, nightly batch |
| Space | Sidecar handles TLS, retry, metrics |
| Parts and whole | Functional core, imperative shell |
| Condition | CQRS: separate write and read models |

### Remember
- Agree on priorities first, score the options second.
- Default to **boring technology**; new tech has harms you don't know yet.
- Separating components creates new trade-offs too.
- Record weights and reasons in an ADR.
### Interview points
- Two seniors disagree on Kafka vs RabbitMQ? → Agree on three criteria, score, run a PoC, write an ADR.
- What does ideality help with? → It makes everyone state the costs and harms.
- How do you present a trade-off? → Give your choice, the priorities, the cost and when you'd switch.
### Common mistakes
- Saying "this option has no downsides", which loses people's trust.
- Scoring five options before agreeing which criterion matters most.
- Removing a coupling before it causes a measurable problem.
::::

::::lab
**Task:** Write MiniWallet's design note (Phase 5): measure Spring MVC + virtual threads against WebFlux for an endpoint that waits 200 ms on a fake bank, settle it in a short ADR with numbers.

**Write yourself:** the two `POST /bank-topups` endpoints, the results table, `docs/adr/001-mvc-vs-webflux.md` · **Agent may help with:** the `fake-bank` module, `pom.xml`, the k6 script.

1. Create `topup-mvc` (MVC, `spring.threads.virtual.enabled=true`, `RestClient`) and `topup-webflux` (`WebClient`), both calling `POST /charge` on `fake-bank`.
2. Warm up the JIT: run each app for 10 seconds at 50 VUs.
3. Run k6 with 300 VUs for 20 seconds; record req/s, p95, `jvm.threads.live`, RSS.
4. Turn virtual threads off in `topup-mvc` (Tomcat's 200 threads) and measure again.
5. Write the ADR: context, the two options, the numbers, the decision, the price you pay.

### What you should see
```text
mvc-virtual       req/s=1386 p95=242.31ms fail=0.00% threads=184 rss=281MB
mvc-platform-200  req/s= 940 p95=417.21ms fail=0.00% threads=368 rss=276MB
webflux           req/s=1418 p95=221.39ms fail=0.00% threads= 21 rss=168MB
```

### Break it
Call `.block()` on the `WebClient` `Mono` inside the WebFlux handler: 100% of requests get `500`, logging `block()/blockFirst()/blockLast() are blocking, which is not supported in thread reactor-http-nio-3`. Switch to a blocking `RestClient`: Reactor can't catch it, the 10 event-loop threads stall 200 ms per call, down to `req/s=49 p95=6.15s`.

### Questions the agent asks you
- The ceiling is 300 VUs / 0.2 s = 1,500 req/s: why does Tomcat with 200 threads stop at 940?
- The numbers are close: why does MiniWallet still choose MVC for services using JPA?
- Why can Reactor catch `block()` but not a blocking JDBC call?
::::

The order list page is slow. One senior wants Redis, thinking about latency. Another wants a read replica, worried that customers won't see the order they just placed. Three meetings go by with no code written. Finally someone opens the query plan: an index is missing, and deep pages use `OFFSET`. Adding the index and switching to keyset pagination solves it.

## Agree on three priority criteria before comparing options

**Ask the person responsible for the three things that matter most, rank them, and only then compare options.**

```mermaid
flowchart TD
  A["Agree on the top 3 dimensions"] --> B["List the options"]
  B --> C["Score with Ideality"]
  C --> D{"How to handle it?"}
  D -->|"Pick a point"| E["Sweet spot on the curve"]
  D -->|"Redesign"| F["Remove the coupling"]
```

| Context | Usually comes first |
| --- | --- |
| A startup looking for customers | Fast and cheap |
| A bank | Reliability and security |

With a ranking you can state your reason: "We need to re-read old data and handle heavy load more than we need simplicity, so I choose Kafka." Others then know which criterion to argue with.

## Scoring options with the TRIZ ideality formula

**Ideality is total benefit divided by total resources plus harm. The formula makes you write down the cost as well.**

Scoring the order page from 1 to 5:

| Option | Benefit | Cost | Harm | Ideality |
| --- | --- | --- | --- | --- |
| Index and keyset | 4 | 1 | 1 | 2 |
| Redis | 3 | 2 | 3, for stale data and invalidation that is hard to time | 0.6 |
| Read replica | Spreads the reads | Extra machines | Replication lag | 0.6 |
| Elasticsearch | 5 | 5 | 4 | Under 0.6 |

Don't trust these numbers too much. They help because two people have to explain why one scores the harm of Redis as 3 and the other as 1.

Options that cost almost nothing often win at this step. So does old, boring technology, because everyone already knows how it tends to fail.

## Choosing a cache TTL or invalidating the cache with CDC

**Where a mistake is easy to fix, pick a moderate TTL. If stale data keeps causing problems, invalidate the cache on events.**

| Approach | You gain | You lose |
| --- | --- | --- |
| Long TTL | Less database load | Data gets stale easily |
| Short TTL | Fresher data | More database load |
| A sweet spot, for example 60 seconds | Quick to do | Stale data still appears at times |
| CDC (change data capture): a database change removes the cache entry almost at once | No more TTL debates | One more pipeline to run, and a team able to run it |

## Removing coupling with functional core, imperative shell

**Many trade-offs exist only because two independent jobs sit in one place (coupling). Separate them and you can have both.**

When discount rules are mixed into database code, thorough tests need a database, and fast tests mean dropping cases.

```java
// Functional core: pure, no I/O, no system clock: tested with JUnit in milliseconds
record Quote(long nights, long subtotal, long discount, long total) {}
final class Pricing {
    static Quote quote(List<Long> nightlyPrices) {
        long subtotal = nightlyPrices.stream().mapToLong(Long::longValue).sum();
        long discount = nightlyPrices.size() >= 3 ? Math.round(subtotal * 0.05) : 0;
        return new Quote(nightlyPrices.size(), subtotal, discount, subtotal - discount);
    }
}

// Imperative shell: thin, handles the DB, transactions, the clock; needs only a few integration tests
@Transactional
public Booking book(BookingRequest req) {
    List<Long> prices = availability.lockNightlyPrices(req.homestayId(), req.checkin(), req.checkout());
    Quote quote = Pricing.quote(prices);
    return bookings.save(Booking.from(req, quote, clock.instant()));
}
```

- Functional core: the price calculation, tested in a few milliseconds.
- Imperative shell: the rest, thin enough for a few integration tests.

In the same way, CQRS separates the read model from the write model, and a sidecar separates networking from the app. Each split has a new cost, like another network hop or reads that lag behind writes. Leave coupling alone until it causes a problem.

## Presenting a trade-off in interviews and in an ADR

**State three things and write them in the ADR: what you chose and for which priority, what you give up, and when to revisit.**

> "I choose a 60-second cache because we put speed and low operational work first. In return, customers may see an old status for up to a minute. If people complain about that, we switch to event-based invalidation."

"This option has no downsides" is the fastest way to lose your listener's trust.

## Exercises

### Exercise 1: HTTP, Kafka or an outbox for sending notifications

A booking service has to tell a notification service about each booking. AI offers three ways: (a) an HTTP call inside the transaction, (b) publish to Kafka after the commit, (c) write to an outbox table and let a separate process send it. It concludes that "(b) is best because it is simple and has no downsides". Score them again.

::::deep[Solution for Exercise 1]
Option (a): benefit 2, cost 1, harm 5. If the notification service is slow or down, booking fails with it. If the message goes out and the transaction then rolls back, the customer gets false news.

Option (b): benefit 4, cost 3, harm 3. If the app dies between the commit and the publish, the notification is lost. That is the downside AI said didn't exist.

Option (c): benefit 5, cost 3, harm 1. The event is written in the same transaction as the booking. In return, the receiver has to cope with duplicates, and the outbox table needs cleaning.

For important notifications, such as payment confirmations, choose (c). For suggestions, where losing a few doesn't matter, (b) is enough.
::::

### Exercise 2: Fast product page reads with exact stock

A product page has to serve 20,000 reads a second, while stock must be exact when someone orders. With one table and one model for both, the two requirements conflict. How do you solve it?

::::deep[Solution for Exercise 2]
Separate looking from buying. The name, pictures and an approximate stock number come from a cache or a read model, and being a few seconds behind is fine.

When someone orders, check on the primary database with one conditional statement: `UPDATE stock SET qty = qty - 1 WHERE sku = ? AND qty > 0`. If no row was updated, it is sold out.

The price is that some people see "in stock" and then can't order. Soften it by showing "almost gone" when stock is low, and by giving a clear reason when an order fails.
::::

## Useful phrases for interviews

- "Before comparing options, can we agree on the top three things we're optimising for?"
- "I'd prioritise throughput and replay over latency here, which is why I'm leaning towards Kafka."
- "The trade-off is fresher data in exchange for more load on the database."
- "This option has the best ideality: a moderate benefit, and it costs us almost nothing to run."
- "Rather than picking a TTL, we can resolve the trade-off by invalidating from the change stream."
- "The root of this trade-off is coupling between the read and write paths, so I'd separate them."
- "I'd default to boring technology here; this isn't where we differentiate."
- "If traffic grows past ten thousand requests per second, I'd revisit this decision."
- "Let me be explicit about the downside: we accept eventual consistency on the listing page."
