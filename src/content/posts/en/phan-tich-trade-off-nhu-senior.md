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

The order list page is slow. One senior wants Redis in front of it, the other wants a read replica. Three meetings go by, both make sense, and nobody has written a line of code.

The first is thinking about latency. The second worries about a customer who has just ordered and can't see the order. They are marking the same paper with two different scales, so three more meetings won't help. In the end somebody opens the query plan. An index is missing, and the deep pages are using `OFFSET`. Add the index, switch to keyset pagination, done.

## Agree on three things first

A family buying a car agrees on what it needs most, then goes to look at models. Design is the same. A startup looking for customers usually needs speed and low cost. A bank needs reliability and security. Ask the person responsible for the three things that matter most, put them in order, and write them on the board.

Once there is an order, you talk differently too. "I choose Kafka" sounds like a preference. "We need to replay old data and handle heavy load more than we need simplicity, so I choose Kafka" tells the others where to disagree.

```mermaid
flowchart TD
  A["Agree on the top 3 dimensions"] --> B["List the options"]
  B --> C["Score with Ideality"]
  C --> D{"How to handle it?"}
  D -->|"Pick a point"| E["Sweet spot on the curve"]
  D -->|"Redesign"| F["Remove the coupling"]
```

## Count what you have to pay

The TRIZ method has a compact formula called ideality: total benefits divided by the sum of the resources spent and the harm done. Anyone can list the benefits. The formula makes you write down the bottom part: money, people on call, data that may be stale, one more system that can break.

Try it on the order page, scoring from 1 to 5. Index and keyset: benefit 4, cost 1, harm 1, which gives 2. Redis: benefit 3, cost 2, harm 3 because of stale data and the difficulty of clearing the cache at the right moment, which gives 0.6. A read replica also gets 0.6, for the machines and the replication lag. Elasticsearch has a benefit of 5, but a cost of 5 and a harm of 4 bring it just below 0.6.

Don't trust these numbers too much. They are useful because they make two people explain why one of them gives Redis a harm of 3 and the other a 1. Options that cost almost nothing often win at this step. So does boring technology, because everyone already knows how it breaks.

## Pick a point, or remove the need to pick

Say you do need a cache. Keep data for a long time and the database rests, but the data gets old; keep it briefly and it is the other way round. The quickest answer is a reasonable middle (the sweet spot), say 60 seconds, and then you move on. Where a mistake is easy to undo, that is what I choose.

The other way is to redesign. Let the cache listen to database changes through CDC and drop an entry the moment it changes, and the argument about seconds disappears. In return you have another pipeline to look after. Do it when this spot keeps hurting and the team can run it.

## Two jobs stuck together

Many trade-offs exist only because two jobs that should be independent live in the same place. That is coupling. Discount rules mixed into code that calls the database are an example: to test thoroughly you have to start a database, and to test quickly you skip cases. Separate them and you get both:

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

The price calculation is now tested in a few milliseconds, and the rest is thin enough for a few integration tests. This style is called functional core, imperative shell. In the same spirit, CQRS separates the read model from the write model, and a sidecar separates networking from the application.

Every separation brings a new price, such as another network hop or a read model that runs behind the writes. If a coupling isn't hurting anyone yet, leave it alone.

## Say the price out loud

"This option has no downsides" is the quickest way to lose people's trust. A complete answer sounds like this:

> "I'd go with a 60-second cache because we put speed and low maintenance first. In exchange, customers may see an old status for up to a minute. If we get complaints about that, we'll move to clearing the cache on events."

Put those three points in the ADR: what you chose and for which priority, what you agreed to give up, and when to look again.

## Exercises

### Exercise 1: The option with no downsides

A booking service has to tell a notification service about each booking. AI offers three ways: (a) an HTTP call inside the transaction, (b) publish to Kafka after the commit, (c) write to an outbox table and let a separate process send it. It concludes that "(b) is best because it is simple and has no downsides". Score them again.

::::deep[Solution for Exercise 1]
Option (a): benefit 2, cost 1, harm 5. If the notification service is slow or down, booking fails with it. If the message goes out and the transaction then rolls back, the customer gets false news.

Option (b): benefit 4, cost 3, harm 3. If the app dies between the commit and the publish, the notification is lost. That is the downside AI said didn't exist.

Option (c): benefit 5, cost 3, harm 1. The event is written in the same transaction as the booking. In return, the receiver has to cope with duplicates, and the outbox table needs cleaning.

For important notifications, such as payment confirmations, choose (c). For suggestions, where losing a few doesn't matter, (b) is enough.
::::

### Exercise 2: Both fast and correct

A product page has to serve 20,000 reads a second, while stock must be exact when someone orders. With one table and one model for both, the two requirements pull in opposite directions. How do you solve it?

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
