---
title: "Analysing trade-offs like a senior: ideality, sweet spots, coupling and separation"
description: "Context-dependent dimensions, dimensional vs alternative trade-offs, the TRIZ ideality formula for scoring options, picking a sweet spot vs resolving the trade-off, boring technology, coupling as the root of trade-offs and the separation principles (sidecar, functional core/imperative shell, CQRS), plus a framework for system design interviews."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [trade-off, triz, cqrs, sidecar-pattern, boring-technology]
---

> **Problem solving and trade-offs** series: [1. Problem solving](/en/posts/giai-quyet-van-de-va-trade-off) · **2. Analysing trade-offs**

Once you've understood the problem properly, you'll usually have several solutions, each good in some ways and bad in others. Choosing between them, and saying clearly what you're giving up for what, is the clearest difference between senior and mid-level engineers, both in design reviews and in system design interviews.

This is part 2 of the series: kinds of trade-offs, the ideality formula for scoring options, when to settle on a balance point and when you can "break" a trade-off by separating components (sidecar, functional core/imperative shell, CQRS), boring technology, and a framework for interview answers. Part 1, [Problem solving like a senior](/en/posts/giai-quyet-van-de-va-trade-off), covers defining problems and finding root causes. This post stands on its own; the one idea worth carrying over is that **a problem is the gap between the reality a stakeholder perceives and the reality they expect**, and you can close it by changing reality, changing perception or adjusting the expectation.

## 1. What is a trade-off?

A trade-off appears when there are several solutions and each one is good on some dimensions and bad on others, so choosing is hard. If there were no trade-offs, you wouldn't need a senior engineer, just a lookup table.

### 1.1 The dimensions depend on context

There's no "best option" in general, only the best on the dimensions your context cares about:

| Context | Dimensions usually prioritised |
| --- | --- |
| Startup searching for product-market fit | Speed of delivery (agility), cost |
| Large enterprise, bank | Reliability, security, scalability, compliance |
| B2C product with many users | Performance, reliability |

The first step in any trade-off discussion is to **agree with the stakeholders on the top three dimensions and their order**. Many technical arguments drag on not because anyone is wrong, but because the two sides silently prioritise different dimensions.

### 1.2 Dimensional and alternative trade-offs

- **Dimensional trade-offs** (problem space): between *quality attributes*. Security vs performance (encryption, authenticating every request), scalability vs cost, polished UI vs power and flexibility, consistency vs availability.
- **Alternative trade-offs** (solution space): between *concrete options*. SQL vs NoSQL, monolith vs microservices, OOP vs FP, Kafka vs RabbitMQ.

The two are linked: **picking a concrete option is how you place yourself at a point on the trade-off curve between attributes**. Choosing microservices means trading operational simplicity for independent deployment and scaling. So when you present, don't just say "I chose Kafka"; say "I prioritised throughput and replayability over low latency and simplicity, so I chose Kafka".

:::pitfall[Scoring options before agreeing on priorities]{level=senior}
A table comparing five options against ten criteria looks very objective, but if you haven't agreed with the stakeholders which dimension matters most (latency? cost? time to market?), everyone silently applies different weights and the argument never ends. The right order: settle the top three dimensions and their weights first, then score; record the weights in the ADR so that when the context changes (a startup becoming an enterprise) people can still see why the old decision made sense.
:::

### 1.3 The ideality formula

TRIZ offers a compact way to think about scoring options:

**Ideality = Σ Benefits / (Σ Resources required + Σ Harmful effects)**

- *Benefits*: gains on each dimension (lower p99, lower cost, higher reliability).
- *Resources*: money, people, time, operational complexity.
- *Harmful effects*: bad consequences (stale data, one more point of failure, vendor lock-in, security risk). A good way to list them is Seven-So-What: ask "we do that, so what?" a few times for each option.

The ideal solution delivers the benefit while costing almost nothing and harming nothing. The classic example: an office building with two elevators overloaded at rush hour. "Widen the clock-in window" has far higher ideality than "install another elevator" even though its benefit is smaller, because its denominator is close to zero.

A scoring example for "the order list page is slow" (scores 1–5, weighted by the agreed priorities):

| Option | Benefit | Resource | Harm | Notes |
| --- | --- | --- | --- | --- |
| A suitable index + keyset pagination | 4 | 1 | 1 | Highest ideality, if the query plan confirms it |
| Redis cache for the first page | 3 | 2 | 3 | Stale data, one more system, tricky invalidation |
| Read replica | 3 | 3 | 2 | Replication lag, machine cost |
| Move to Elasticsearch | 5 | 5 | 4 | Data sync, an entire extra stack |

The numbers are just a device to make people state their assumptions; the real value is the discussion about why Redis's harm is a 3 and not a 1.

### 1.4 Pick a sweet spot or resolve the trade-off

Picture a plane with two axes, "bad on X" and "bad on Y". The options you have sit on a curve (the Pareto front): improve X and Y gets worse. The ideal point is the origin: bad on neither. There are two ways to deal with it:

1. **Pick a sweet spot**: accept the curve and choose the point that fits the context. Example: a 60-second cache TTL balances database load against freshness.
2. **Resolve the trade-off**: find a new design that pushes the whole curve towards the origin. Example: instead of choosing a TTL, use CDC (reading the binlog/WAL) to invalidate almost immediately, giving both low database load and fresh data.

:::tradeoff[Pick a sweet spot or find a way to resolve the trade-off]{level=senior}
- **Sweet spot**: fast, low risk, uses known options; but you always lose something on one dimension, and when the context changes (10× the load) the old balance point stops being right.
- **Resolving the trade-off** (a new design, separating components, changing the data model): can be better on every dimension, but costs design effort, usually adds new components, and brings harmful effects you don't know yet.
Pick a sweet spot when the problem isn't your competitive core, the deadline is close, or mistakes are cheap. Invest in resolving the trade-off when it's a recurring bottleneck, the sacrificed dimension is something users genuinely care about, and the team can operate the new part. Either way, record in an ADR the point you chose, why, and which conditions would make you revisit it.
:::

## 2. Traps when discussing trade-offs

**Seeing only one side.** Rich Hickey's well-known line: programmers know the benefits of everything and the trade-offs of nothing. Neal Ford and Mark Richards call the corresponding idea the first law of software architecture: everything in architecture is a trade-off; if you think you've found something that isn't, you just haven't identified the trade-off yet.

:::pitfall[Presenting an option with no downsides]{level=senior}
In an interview or design review, "this option has no downsides" is a red flag: listeners will assume you haven't analysed it, not that it's perfect. For every choice, cover at least what it costs (money, people, complexity), how it fails (failure modes), what it locks you into, and when you'd switch to something else. A useful template: "I chose X because A and B matter most; in exchange we accept C; if load goes beyond N we'd move to Y."
:::

**Underestimating the unknown.** New technology comes with harmful effects you don't know about because nobody on the team has hit them yet: early-version bugs, thin documentation, a small hiring pool, missing monitoring tools. That's the reasoning behind the **boring technology** movement: every company has only a few "innovation tokens", so spend them on what differentiates you and use boring tools, whose failure modes are well understood, for everything else.

:::tradeoff[Boring technology vs new technology]{level=senior}
- **Boring technology** (PostgreSQL, Redis, a well-modularised monolith): failure modes are known and documented, hiring is easy, tooling is mature. In exchange it may not be the absolute best fit for a specific problem.
- **New technology**: may solve the problem markedly better, but carries unknown harmful effects (bugs, no operational experience, a small community), and that cost is usually underestimated because nobody can list it.
A practical rule: default to boring technology; choose something new only when it addresses the product's real differentiator, someone on the team owns running it, and there's a way back if it fails. Before adding a new system, ask "can the PostgreSQL we already run do 80% of this?" (for example, a table as a queue with `SKIP LOCKED` before standing up a broker).
:::

## 3. Coupling: the root of many trade-offs

Many trade-offs exist because **two things that should be independent are tied together**. When reads and writes share one model, optimising for reads (denormalising, lots of indexes) hurts writes, and vice versa. When business logic is mixed with I/O, fast tests are hard and changing the database is scary. When every service handles its own TLS, retries and metrics, changing one security policy means redeploying every service.

Separate the two and each side can optimise for its own dimension, so the trade-off disappears (or shrinks a lot). TRIZ systematises this as **separation principles**:

| Principle | Everyday example | Software example |
| --- | --- | --- |
| **Separation in time** | An umbrella folds when not in use and opens in the rain | A startup prioritises agility and cost first, reliability and security later, phase by phase; feature flags; batch at night, real time by day |
| **Separation in space** | A multi-tool: a knife at one end, a hammer at the other | **Sidecar**: TLS, retries and metrics in a process next to the app; separating hot data (cache) from cold data (archive) |
| **Separation between parts and the whole** | A bicycle chain: each link is rigid, the chain is flexible | **Functional core, imperative shell**: a pure, immutable, easily tested core; a thin shell that handles I/O and state |
| (Extension) **Separation on condition** | Glasses that darken in sunlight | **CQRS**: a normalised write model, a denormalised read model, each optimised separately |

### 3.1 Functional core, imperative shell in Java

A small example: pricing a booking. The tangled version reads the system clock, calls repositories and does the maths in one method, so testing the discount requires a database. Pull the core out:

```java
// Functional core: pure, no I/O, no system clock
record Quote(long nights, long subtotal, long discount, long total) {}

final class Pricing {
    static Quote quote(List<Long> nightlyPrices) {
        long subtotal = nightlyPrices.stream().mapToLong(Long::longValue).sum();
        long discount = nightlyPrices.size() >= 3 ? Math.round(subtotal * 0.05) : 0;
        return new Quote(nightlyPrices.size(), subtotal, discount, subtotal - discount);
    }
}

// Imperative shell: handles I/O, transactions, the clock
@Service
@RequiredArgsConstructor
class BookingService {
    private final AvailabilityRepository availability;
    private final BookingRepository bookings;
    private final Clock clock;

    @Transactional
    public Booking book(BookingRequest req) {
        List<Long> prices = availability.lockNightlyPrices(req.homestayId(), req.checkin(), req.checkout());
        Quote quote = Pricing.quote(prices);              // call the core
        return bookings.save(Booking.from(req, quote, clock.instant()));
    }
}
```

`Pricing.quote` is tested with a few lines of JUnit that run in milliseconds without Spring. The shell is thin enough that a handful of integration tests cover it. The "fast tests vs realistic tests" trade-off is partly resolved by separating. (Note the fields are `final`: with `@RequiredArgsConstructor`, a non-final field isn't part of the constructor and never gets injected.)

:::tradeoff[CQRS: separate read and write models to resolve a trade-off]{level=senior}
When one model has to serve both writes (normalisation, constraints, short transactions) and reads (pre-joined data, many indexes, full-text search), every optimisation for one side hurts the other. CQRS splits it into a write model and one or more read models updated from events or CDC. Benefit: each side is optimised and scaled independently. Cost: reads lag behind (eventual consistency), there's a sync pipeline to monitor, and users may not immediately see their own changes (some screens need read-your-writes). It's only worth it when read and write load differ sharply or read queries look nothing like the write structure; for ordinary CRUD, one model and a few indexes are enough.
:::

:::tradeoff[Sidecar or an in-process library]{level=senior}
Cross-cutting concerns (mTLS, retries, rate limiting, metrics) can live in a library inside the app or in a sidecar (a service mesh such as Istio/Linkerd, or an agent next to the app).
- **Library** (Resilience4j, Micrometer): no extra network hop, easy to debug, but one implementation per language, and changing a policy means redeploying every service.
- **Sidecar**: separation in space, language-independent, and the platform team can change policies without touching app code; in exchange there's latency on every hop (typically around a millisecond or less), extra resources per pod, and one more layer to understand when debugging.
A few services in one language: a library is usually enough. Dozens of services, several languages and uniform security requirements: a sidecar pays off.
:::

:::pitfall[Separating components to resolve a trade-off creates new trade-offs]{level=senior}
Sidecars, CQRS, splitting services or adding CDC all resolve an old trade-off by removing coupling, but each adds something new: a network hop, a sync pipeline to monitor, eventual consistency, one more thing that can break at 2 a.m. Before separating, rerun Seven-So-What on the new design and put those consequences in the denominator of the ideality formula. If the current coupling isn't causing real, measurable pain, leaving it alone is often the right call.
:::

## 4. Applying it in system design interviews

Putting both parts together gives a framework for answers:

1. **Clarify the problem** (5–10 minutes, see [part 1](/en/posts/giai-quyet-van-de-va-trade-off)): who uses it, for what, at what scale (QPS, data volume, growth), and which dimension matters most (latency, consistency, cost). State your assumptions out loud.
2. **Break it down**: the main flows, and which part is hardest (usually concurrent writes, consistency, hot spots).
3. **Propose the simplest design that works**, then evolve it around the bottlenecks.
4. **For every decision**: two options, which you pick, what it costs, when you'd switch. Check yourself with five questions: order (is ordering needed), duplication (what if it runs twice), relationship (who owns the data), direction (who depends on whom), consistency (sync or async, and how much lag).
5. **Finish with risks and next steps**: what's still weak and what you'd measure to validate it.

Communicate top-down: whenever you move to a new part, state the conclusion first.

## Exercises

### Exercise 1: Score options with ideality

*Task (paraphrased):* A booking service must send an event to a notification service. Three options: (a) a synchronous HTTP call inside the transaction, (b) publishing to Kafka after the commit, (c) an outbox table plus a relay. Score benefit / resource / harm and choose.

*Suggested solution:*

| Option | Benefit | Resource | Harm | Reason |
| --- | --- | --- | --- | --- |
| (a) Synchronous HTTP | 2 | 1 | 5 | A slow or dead notification service breaks booking; if the transaction rolls back after the call, the notification is wrong |
| (b) Kafka after commit | 4 | 3 | 3 | A crash between commit and publish loses the event |
| (c) Outbox + relay | 5 | 3 | 1 | The event is written in the same transaction; the relay can resend; consumers must be idempotent and the outbox table needs cleaning |

Pick (c) if the notification matters (payment confirmation); (b) can be acceptable for "nice to have" notifications. Check it against the checklist too: Duplication (the relay may resend, so consumers must dedupe), Order (use `booking_id` as the key if per-booking ordering matters).

### Exercise 2: Apply a separation principle

*Task (paraphrased):* A product detail page must (1) read extremely fast at 20,000 QPS and (2) have exact stock when an order is placed. With one model and one table, the two requirements pull in opposite directions. Use a separation principle to resolve it.

*Suggested solution:* Separate between parts and the whole, or on condition: the "display" part (name, description, images, approximate stock) is served from a cache or read model and may lag by a few seconds; the "order" part checks stock on the primary database with a conditional update (`UPDATE stock SET qty = qty - 1 WHERE sku = ? AND qty > 0`). Users may occasionally see "in stock" and then fail to order, so change the perception too: show "almost gone" when stock is low and give a clear message when the order fails. The fast-reads-vs-exactness trade-off is resolved by not asking one place to do both.

## Interview questions

### Junior

:::interview[What is a trade-off? Give a backend example.]{level=junior}
A trade-off is when improving one aspect means accepting something worse in another. Caching, for instance: reads get faster and the database gets lighter, but data can be stale until the TTL expires and there's one more system to run. Or an index: faster reads, but slower writes and more storage.
:::

### Mid

:::interview[How do dimensional and alternative trade-offs differ?]{level=mid}
Dimensional trade-offs live in the problem space, between quality attributes: security vs performance, consistency vs availability, scalability vs cost. Alternative trade-offs live in the solution space, between concrete options: SQL vs NoSQL, monolith vs microservices. They're linked: choosing an option places you at a point on the curve between attributes, so when presenting, state the attributes you prioritised before naming the technology.
:::

:::interview[Why do many teams choose "boring technology"?]{level=mid}
Because familiar technology has known failure modes, documentation, tooling and people you can hire; the harmful effects of new technology usually aren't in the comparison table because nobody has hit them yet. The idea is that a company only has a few "innovation tokens", so spend them on what differentiates the product. It doesn't mean never using anything new, but there should be a clear reason, an owner to run it and a way back.
:::

### Senior

:::interview[Two seniors on your team disagree on Kafka vs RabbitMQ. How do you handle it?]{level=senior}
First clarify the context: agree on the top three attributes for this use case (say per-key ordering, replay, latency, operational simplicity). The disagreement often comes from each person silently prioritising something different. Then score each option on those attributes, list the harmful effects, and if the argument is about numbers, run a PoC with realistic load. Record the decision in an ADR with the rejected option and the conditions for revisiting it. If they still disagree, the accountable person (tech lead, architect) decides and the team disagrees and commits.
:::

:::interview[Give an example of a trade-off you "resolved" rather than just picking a balance point.]{level=senior}
Cache invalidation: instead of choosing between a long TTL (light database, stale data) and a short one (fresh data, heavy database), use CDC on the WAL/binlog to evict cache entries as soon as data changes, keeping a long TTL as a safety net. Or CQRS: separate the read and write models so each is optimised on its own. How to tell it: name the coupling that caused the trade-off, how you separated it (in time, in space, parts vs whole), and the new harmful effects the design brought (a CDC pipeline to monitor, eventual consistency).
:::

:::interview[How does the TRIZ ideality formula help you choose an option?]{level=senior}
Ideality = total benefits / (total resources + total harmful effects). It forces you to look at the denominator: an option with a moderate benefit that costs and harms almost nothing (moving a batch job, adding an index) often beats one with a big benefit that adds a whole system. The numbers aren't precise; the value is that everyone has to state their assumptions about cost and harm, especially long-term operational cost.
:::

:::interview[Which trade-off does functional core, imperative shell resolve?]{level=senior}
The one between fast, easy-to-reason-about tests and the need to do I/O, transactions and read the clock. The core holds only pure logic (input → output, no side effects), tested with millisecond unit tests; the thin shell handles I/O and calls the core, so it needs only a few integration tests. It's separation between parts and the whole: each part is rigid (pure, immutable), while the whole can still do stateful work. In Spring: records and static methods for the calculations, a `@Service` that only orchestrates, and an injected `Clock` instead of calling `now()` inside the core.
:::

:::interview[In a system design interview, how do you talk about trade-offs convincingly?]{level=senior}
Top-down: the conclusion first ("I'd pick X"), then the attributes I prioritised ("because A and B matter most here"), the price I accept ("in exchange, C"), the failure modes and how to mitigate them, and the condition that would change the decision ("if QPS goes past N, I'd move to Y"). Always mention at least one rejected alternative and why. Never claim "no downsides", and state your assumptions so the interviewer can change one and see how you adapt.
:::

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

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
