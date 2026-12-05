---
title: "Analysing trade-offs like a senior: ideality, sweet spots, coupling and separation"
description: "Context-dependent dimensions, dimensional vs alternative trade-offs, the TRIZ ideality formula for scoring options, picking a sweet spot vs resolving the trade-off, boring technology, coupling as the root of trade-offs and the separation principles (sidecar, functional core/imperative shell, CQRS), plus a framework for system design interviews."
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
```mermaid
flowchart TD
  A["Agree on the top 3 dimensions"] --> B["List the options"]
  B --> C["Score with Ideality"]
  C --> D{"How to handle it?"}
  D -->|"Pick a point"| E["Sweet spot on the curve"]
  D -->|"Redesign"| F["Remove the coupling"]
```

- There's no generic "best" option: agree on the top 3 dimensions and their order **before** scoring.
- Ideality = Σ benefits / (Σ resources + Σ harms); an option that costs almost nothing often wins.
- Two ways out: pick a sweet spot on the curve, or redesign to push the whole curve towards the origin.
- Many trade-offs come from coupling; splitting (sidecar, functional core, CQRS) shrinks them but creates new ones.
- Trap number one: saying "this option has no downsides".

**Read on if:** your team keeps arguing between two designs.
:::

::::sheet
### Dimensions depend on context
There is no "best option" in general. First agree with stakeholders on the **top three dimensions** and their order, **before** scoring anything.

| Context | Priority dimensions |
| --- | --- |
| Startup seeking product-market fit | Feature speed, cost |
| Bank, large enterprise | Reliability, security, compliance |
| B2C with many users | Performance, reliability |

### Two kinds of trade-off
**Dimensional**: between quality attributes. **Alternative**: between concrete options. Picking a technology means picking a point on the attribute curve.

- Dimensional: security vs performance, consistency vs availability.
- Alternative: SQL vs NoSQL, monolith vs microservices.
- Say "we favour throughput and replay, so Kafka".
- Don't just say "I picked Kafka".

### Scoring with ideality
The TRIZ formula forces you to look at the **denominator**, not only the benefits. Options that cost almost nothing often win.

```text
Ideality = Σ Benefits
         / (Σ Resources + Σ Harmful effects)

Lifts overloaded at rush hour:
  Add a lift: big benefit, big cost
  Stagger start times: denominator ~0, wins
```

### Sweet spot or resolve it
Options sit on a curve: better X means worse Y. Either pick a **sweet spot**, or redesign to push the whole curve toward the origin.

```mermaid
flowchart TD
  A{"Cache: freshness vs DB load"} -->|"Pick a point"| B["60-second TTL"]
  A -->|"Redesign"| C["CDC reads binlog/WAL"]
  C --> D["Near-instant invalidation"]
  B --> E["ADR: reason, review trigger"]
  D --> E
```

### Coupling creates trade-offs
Many trade-offs exist because two things that should be independent are **tied together**. Separate them with the **separation principles** and each side optimises on its own.

| Separate by | Software example |
| --- | --- |
| Time | Feature flags, nightly batch |
| Space | Sidecar handles TLS, retry, metrics |
| Parts and whole | Functional core, imperative shell |
| Condition | CQRS: separate write and read models |

### Remember
- Agree on priorities first, score the options second.
- Default to boring technology; new tech hides unknown harms.
- Separating components creates new trade-offs too.
- Record weights and reasons in an ADR.
### Interview points
- Two seniors disagree on Kafka vs RabbitMQ? → Agree top three attributes, score, PoC, ADR.
- What does ideality help with? → It forces costs and harms into the open.
- How to present a trade-off? → Conclusion, priorities, accepted cost, when you'd switch.
### Common mistakes
- Saying "this option has no downsides": listeners assume you didn't analyse it.
- Scoring five options before agreeing which dimension matters most.
- Removing a coupling before it causes measurable pain.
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

## 1. The problem

Two seniors argue for three meetings: a Redis cache or a read replica for the slow orders page. One silently prioritises latency, the other data freshness. In the end, one index and keyset pagination were enough.

## 2. Key idea

Like buying a car: the family agrees on what matters most before comparing models. The first job is to **agree on the top 3 dimensions and their order**: startups usually favour speed and cost; banks favour reliability and security.

Don't say "I chose Kafka"; say "I prioritised throughput and replay over low latency and simplicity, so Kafka": state the choice in terms of what it favours.

### 2.1 Scoring with ideality

**Ideality = Σ Benefits / (Σ Resources + Σ Harmful effects)** (from TRIZ) forces you to look at the denominator: money, people, complexity, stale data, vendor lock-in. Two lifts overloaded at rush hour: "stagger clock-in times" beats "install another lift" because its denominator is close to zero.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| **Sweet spot** (a 60-second cache TTL) | not your competitive core, near deadline, mistakes are cheap | load is about to grow 10x |
| **Resolve the trade-off** (CDC-driven invalidation) | a recurring bottleneck, the sacrificed dimension is what users need | the team can't operate the new part yet |

### 2.2 Coupling is the root of many trade-offs

Many trade-offs exist because two things that should be independent are bound together. Separate them and each side optimises on its own:

- **In time**: feature flags; batch at night, realtime by day.
- **In space**: a **sidecar** handles TLS, retries, metrics; separate hot and cold data.
- **Between part and whole**: **functional core, imperative shell**.
- **By condition**: **CQRS**, separate write and read models.

Splitting creates new trade-offs too: network hops, sync pipelines, eventual consistency. If the coupling doesn't hurt yet, keep it. Default to **boring technology**.

## 3. In Java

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

Discount logic no longer needs a database to test.

::::deep[A scoring example and how to state downsides]
A slow orders list page, scored 1–5:

| Option | Benefit | Resource | Harm | Notes |
| --- | --- | --- | --- | --- |
| The right index + keyset pagination | 4 | 1 | 1 | highest ideality if the query plan confirms it |
| Redis cache for the first page | 3 | 2 | 3 | stale data, another system, hard invalidation |
| Read replica | 3 | 3 | 2 | replication lag, machine cost |
| Move to Elasticsearch | 5 | 5 | 4 | data sync, a whole new stack |

- The numbers just force people to state their assumptions; the real value is the discussion of why Redis's harm is 3, not 1. List harms by asking "and then what?" a few times per option.
- A template: "I chose X because we prioritise A and B; in return we accept C; if load passes N we switch to Y." Record the priority order, the chosen point and the revisit condition in an ADR.
- Rich Hickey: programmers know the benefits of everything and the trade-offs of nothing.
::::

## 4. Working with AI

**Delegate to AI:** listing options, drafting a scoring table, asking "and then what?" for each option.

**Check the AI's table:**

- [ ] The priority order was agreed with stakeholders before scoring.
- [ ] Every option has resource and harm columns, not just benefits.
- [ ] The chosen option has its downsides written down and a revisit condition.

## 5. Exercises

### Exercise 1: Score ideality

A booking service must send events to a notification service. AI proposes three options: (a) a synchronous HTTP call inside the transaction, (b) publishing to Kafka after commit, (c) an outbox table + relay, and concludes "(b) is best because it's simple with no downsides". Score them and choose.

::::deep[Solution to Exercise 1]
| Option | Benefit | Resource | Harm | Why |
| --- | --- | --- | --- | --- |
| (a) Synchronous HTTP | 2 | 1 | 5 | a slow or dead notification service breaks booking; sent then rolled back means a wrong notification |
| (b) Kafka after commit | 4 | 3 | 3 | a crash between commit and publish loses the event |
| (c) Outbox + relay | 5 | 3 | 1 | the event is written in the same transaction; needs idempotent consumers and outbox cleanup |

Choose (c) if the notification matters (payment confirmation); (b) is acceptable for "nice to have" notifications. "No downsides" is a sign nobody analysed it.
::::

### Exercise 2: Apply a separation principle

A product page must (1) read extremely fast at 20,000 QPS and (2) have accurate stock when ordering. One model and one table pull the two requirements in opposite directions. How do you resolve it?

::::deep[Solution to Exercise 2]
- Separate by condition: the **display** part (name, images, approximate stock) is served from a cache or read model, allowed to lag a few seconds.
- The **ordering** part checks stock on the primary DB with a conditional update: `UPDATE stock SET qty = qty - 1 WHERE sku = ? AND qty > 0`.
- Change the display too: "almost gone" when stock is low, a clear message when an order fails. Fast reads and accuracy are reconciled by not making one place do both.
::::

## Summary

- Agree on the top 3 dimensions and their order before scoring.
- Ideality looks at resources and harms too; near-free options often win.
- A sweet spot is quick and cheap; resolving the trade-off is better but adds parts.
- Splitting coupling (time, space, part–whole, CQRS) creates new trade-offs.
- Default to boring technology; always state the downsides.

Back to: [Part 1: Problem solving](/en/posts/giai-quyet-van-de-va-trade-off).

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
