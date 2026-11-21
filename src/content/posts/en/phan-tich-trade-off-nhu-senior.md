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

Once you understand the problem, you usually have several solutions, each good in some ways and bad in others. This post shows how to score options, when to settle on a balance point, when you can "break" a trade-off by separating components, and how to present it like a senior. Part 1, [Problem solving like a senior](/en/posts/giai-quyet-van-de-va-trade-off), covers defining problems; the one idea to carry over is that **a problem is the gap between the reality a stakeholder perceives and the reality they expect**, closed by changing reality, changing perception or adjusting the expectation.

:::summary
- There's no "best option" in general: agree with stakeholders on the top three dimensions and their order **before** scoring anything.
- Dimensional trade-offs are between quality attributes; alternative trade-offs are between concrete options. Picking a technology = picking a point on the attribute curve.
- Ideality = Σ benefits / (Σ resources + Σ harmful effects). Options that cost almost nothing (an index, a shifted schedule) often win.
- Two ways out: pick a sweet spot on the curve, or redesign to push the whole curve towards the origin.
- Many trade-offs come from coupling; separating in time, in space, between parts and the whole, or on condition (sidecar, functional core, CQRS) shrinks them, but separation brings new trade-offs.
- Default to boring technology; new technology carries harms nobody can list yet.
- Trap #1: saying "this option has no downsides".

**Picture it:** like buying a car: the family first agrees on what matters most (cheap, roomy or fuel-efficient), then compares models.
:::

**At a glance:**

```mermaid
flowchart TD
  A["Agree top 3 dimensions"] --> B["List the alternatives"]
  B --> C["Score with Ideality"]
  C --> D{"How to resolve?"}
  D -->|"Pick a point"| E["Sweet spot on curve"]
  D -->|"Redesign"| F["Remove the coupling"]
  F --> G["Push curve toward origin"]
  E --> H["State what you trade"]
  G --> H
```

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

## 1. What is a trade-off?

**Key idea:** a trade-off appears when there are several solutions and each is good on some dimensions and bad on others. Without trade-offs you wouldn't need a senior engineer, just a lookup table.

### 1.1 The dimensions depend on context

**Key idea:** "best" always means best on the dimensions your context cares about, so the first step is to **agree with the stakeholders on the top three dimensions and their order**.

| Context | Dimensions usually prioritised |
| --- | --- |
| Startup searching for product-market fit | Speed of delivery (agility), cost |
| Large enterprise, bank | Reliability, security, scalability, compliance |
| B2C product with many users | Performance, reliability |

Arguments drag on not because anyone is wrong, but because the two sides silently prioritise different dimensions. These dimensions are quality attributes, one of the four groups of architectural drivers that pull on each other in [Pragmatic software architecture: architectural drivers](/en/posts/kien-truc-phan-mem-thuc-dung-architectural-driver). When the argument is with a junior you mentor, the [mentoring post](/en/posts/mentoring-cho-senior-engineer) covers asking for their reasoning first, separating taste from principle, and disagree and commit.

### 1.2 Dimensional and alternative trade-offs

**Key idea:** dimensional trade-offs are between quality attributes (problem space); alternative trade-offs are between concrete options (solution space). Picking an option places you at a point on the curve between attributes.

- **Dimensional:** security vs performance (encryption, authenticating every request), scalability vs cost, polished UI vs power and flexibility, consistency vs availability.
- **Alternative:** SQL vs NoSQL, monolith vs microservices, OOP vs FP, Kafka vs RabbitMQ.

For example, choosing microservices trades operational simplicity for independent deployment and scaling. So when you present, don't just say "I chose Kafka". Say "I prioritised throughput and replayability over low latency and simplicity, so I chose Kafka".

:::pitfall[Scoring options before agreeing on priorities]{level=senior}
A table of five options × ten criteria looks objective, but until you've settled which dimension matters most (latency? cost? time to market?), everyone silently applies different weights and the argument never ends.

The right order: settle the top three dimensions and their weights, then score. Record the weights in the ADR (Architecture Decision Record, a document capturing one architectural decision and its reasons), so that when the context changes (a startup becoming an enterprise) people can still see why the old decision made sense.
:::

### 1.3 The ideality formula

**Key idea:** TRIZ (a Soviet method for inventive problem solving) scores options with **Ideality = Σ Benefits / (Σ Resources required + Σ Harmful effects)**. It forces you to look at the denominator, not just the benefits.

- *Benefits*: gains on each dimension (lower p99, lower cost, higher reliability).
- *Resources*: money, people, time, operational complexity.
- *Harmful effects*: bad consequences (stale data, one more point of failure, vendor lock-in, security risk). List them with Seven-So-What: ask "we do that, so what?" a few times for each option.

The ideal solution delivers the benefit while costing and harming almost nothing. Example: two elevators overloaded at rush hour. "Widen the clock-in window" has higher ideality than "install another elevator" despite a smaller benefit, because its denominator is close to zero.

::::deep[An ideality scoring example: the slow order list page]
Scores 1–5, weighted by the agreed priorities:

| Option | Benefit | Resource | Harm | Notes |
| --- | --- | --- | --- | --- |
| A suitable index + keyset pagination | 4 | 1 | 1 | Highest ideality, if the query plan confirms it |
| Redis cache for the first page | 3 | 2 | 3 | Stale data, one more system, tricky invalidation |
| Read replica | 3 | 3 | 2 | Replication lag, machine cost |
| Move to Elasticsearch | 5 | 5 | 4 | Data sync, an entire extra stack |

The numbers are just a device to make people state their assumptions. The real value is the discussion about why Redis's harm is a 3 and not a 1.
::::

### 1.4 Pick a sweet spot or resolve the trade-off

**Key idea:** the options sit on a curve (the Pareto front: improve X and Y gets worse). Either pick the point that fits your context (a sweet spot), or find a new design that pushes the whole curve towards the origin, where nothing is bad.

1. **Pick a sweet spot**: a 60-second cache TTL balances database load against freshness.
2. **Resolve the trade-off**: instead of choosing a TTL, use CDC (change data capture, reading the binlog/WAL to learn which rows just changed) to invalidate almost immediately. Low database load and fresh data.

:::tradeoff[Pick a sweet spot or find a way to resolve the trade-off]{level=senior}
- **Sweet spot**: fast, low risk, uses known options. But you always lose something on one dimension, and when the context changes (10× the load) the old balance point stops being right.
- **Resolving the trade-off** (a new design, separating components, changing the data model): can be better on every dimension, but costs design effort, adds components and brings harmful effects you don't know yet.

Pick a sweet spot when the problem isn't your competitive core, the deadline is close, or mistakes are cheap. Resolve it when it's a recurring bottleneck, the sacrificed dimension is something users genuinely need, and the team can run the new part. Either way, record in an ADR the point you chose, why, and when you'd revisit it.
:::

## 2. Traps when discussing trade-offs

**Key idea:** the two big traps are seeing only the benefits of the option you like, and underestimating the harm of things you've never operated.

**Seeing only one side.** Rich Hickey: programmers know the benefits of everything and the trade-offs of nothing. Neal Ford and Mark Richards call it the first law of software architecture: everything is a trade-off; if you think you've found something that isn't, you just haven't identified the trade-off yet.

:::pitfall[Presenting an option with no downsides]{level=senior}
"This option has no downsides" is a red flag: listeners assume you haven't analysed it. For every choice, cover at least what it costs (money, people, complexity), how it fails (failure modes), what it locks you into, and when you'd switch.

A template: "I chose X because A and B matter most; in exchange we accept C; if load goes beyond N we'd move to Y."
:::

**Underestimating the unknown.** New technology has harmful effects nobody on the team has hit yet: early-version bugs, thin documentation, a small hiring pool, missing monitoring tools. That's the reasoning behind the **boring technology** movement: every company has only a few "innovation tokens", so spend them on what differentiates you and use boring tools, whose failure modes are well understood, for everything else. The same goes for time estimates: don't guess at unknowns, timebox a spike, as in the [estimating and breaking down work post](/en/posts/uoc-luong-va-chia-viec).

::::deep[Boring or new technology: a rule for choosing]
:::tradeoff[Boring technology vs new technology]{level=senior}
- **Boring technology** (PostgreSQL, Redis, a well-modularised monolith): failure modes are known and documented, hiring is easy, tooling is mature. In exchange it may not be the absolute best fit for a specific problem.
- **New technology**: may solve the problem markedly better, but carries unknown harmful effects (bugs, no operational experience, a small community). That cost is usually underestimated because nobody can list it.

A practical rule: default to boring technology. Choose something new only when it addresses the product's real differentiator, someone on the team owns running it, and there's a way back. Before adding a system, ask "can the PostgreSQL we already run do 80% of this?" (for example, a table as a queue with `SKIP LOCKED` before standing up a broker).
:::
::::

## 3. Coupling: the root of many trade-offs

**Key idea:** many trade-offs exist because **two things that should be independent are tied together** (coupling). Separate them and each side optimises for its own dimension, so the trade-off disappears or shrinks a lot.

- Reads and writes share one model: optimising for reads (denormalising, lots of indexes) hurts writes, and vice versa.
- Business logic mixed with I/O: fast tests are hard, changing the database is scary.
- Every service handles its own TLS, retries and metrics: changing a security policy means redeploying every service.

TRIZ systematises separating as **separation principles**:

| Principle | Everyday example | Software example |
| --- | --- | --- |
| **Separation in time** | An umbrella folds when not in use and opens in the rain | A startup prioritises agility and cost first, reliability and security later, phase by phase; feature flags; batch at night, real time by day |
| **Separation in space** | A multi-tool: a knife at one end, a hammer at the other | **Sidecar**: TLS, retries and metrics in a process next to the app; separating hot data (cache) from cold data (archive) |
| **Separation between parts and the whole** | A bicycle chain: each link is rigid, the chain is flexible | **Functional core, imperative shell**: a pure, immutable, easily tested core; a thin shell that handles I/O and state |
| (Extension) **Separation on condition** | Glasses that darken in sunlight | **CQRS**: a normalised write model, a denormalised read model, each optimised separately |

::::deep[Two trade-offs of separating: CQRS and sidecars]
:::tradeoff[CQRS: separate read and write models to resolve a trade-off]{level=senior}
When one model serves both writes (normalisation, constraints, short transactions) and reads (pre-joined data, many indexes, full-text search), every optimisation for one side hurts the other. CQRS (Command Query Responsibility Segregation) splits it into a write model and one or more read models updated from events or CDC.

- **Benefit:** each side is optimised and scaled independently.
- **Cost:** reads lag behind (eventual consistency), there's a sync pipeline to monitor, and users may not immediately see their own changes (some screens need read-your-writes).

It's only worth it when read and write load differ sharply, or read queries look nothing like the write structure. For ordinary CRUD, one model and a few indexes are enough.
:::

:::tradeoff[Sidecar or an in-process library]{level=senior}
Cross-cutting concerns (mTLS, retries, rate limiting, metrics) can live in a library inside the app or in a sidecar (a service mesh such as Istio/Linkerd, or an agent next to the app).

- **Library** (Resilience4j, Micrometer): no extra network hop, easy to debug. But one implementation per language, and changing a policy means redeploying every service.
- **Sidecar**: separation in space, language-independent, and the platform team changes policies without touching app code. In exchange there's latency on every hop (typically around a millisecond or less), extra resources per pod, and one more layer to understand when debugging.

A few services in one language: a library is usually enough. Dozens of services, several languages and uniform security requirements: a sidecar pays off.
:::
::::

:::pitfall[Separating components to resolve a trade-off creates new trade-offs]{level=senior}
Sidecars, CQRS, splitting services or adding CDC all remove an old coupling, but each adds something new: a network hop, a sync pipeline to monitor, eventual consistency, one more thing that can break at 2 a.m.

Before separating, rerun Seven-So-What on the new design and put the consequences in the ideality denominator. If the current coupling isn't causing real, measurable pain, leaving it alone is often right.
:::

### 3.1 Functional core, imperative shell in Java

**Key idea:** separate the pure calculation (the functional core: input in, output out, no I/O) from the database calls, transactions and clock (the imperative shell). The core is tested with millisecond unit tests; the thin shell needs only a few integration tests.

Example: pricing a booking. The tangled version reads the clock, calls repositories and does the maths in one method, so testing the discount needs a database. Pull the core out:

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

`Pricing.quote` is tested with a few lines of JUnit, no Spring needed; the "fast tests vs realistic tests" trade-off is partly resolved. Note the fields are `final`: with `@RequiredArgsConstructor`, a non-final field isn't part of the constructor and never gets injected.

## 4. Applying it in system design interviews

**Key idea:** clarify, break down, propose the simplest design, then for every decision say what you trade for what. Whenever you move to a new part, state the conclusion first (top-down).

1. **Clarify the problem** (5–10 minutes, see [part 1](/en/posts/giai-quyet-van-de-va-trade-off)): who uses it, for what, at what scale (QPS, data volume, growth), and which dimension matters most (latency, consistency, cost). State your assumptions out loud.
2. **Break it down**: the main flows, and which part is hardest (usually concurrent writes, consistency, hot spots).
3. **Propose the simplest design that works**, then evolve it around the bottlenecks.
4. **For every decision**: two options, which you pick, what it costs, when you'd switch. Check yourself with five questions:
   - order: is ordering needed;
   - duplication: what if it runs twice;
   - relationship: who owns the data;
   - direction: who depends on whom;
   - consistency: sync or async, and how much lag.
5. **Finish with risks and next steps**: what's still weak and what you'd measure to validate it.

The four-step process and how to turn requirements into numbers (DAU, QPS, p99) are in [The system design interview: process and requirements](/en/posts/phong-van-system-design-quy-trinh-va-yeu-cau); the foundational trade-offs such as CAP, PACELC, p99 and MTTR are in [Design principles: CAP, scalability, performance and availability](/en/posts/nguyen-tac-scalability-performance-availability).

## Exercises

### Exercise 1: Score options with ideality

*Task (paraphrased):* A booking service must send an event to a notification service. Three options: (a) a synchronous HTTP call inside the transaction, (b) publishing to Kafka after the commit, (c) an outbox table plus a relay. Score benefit / resource / harm and choose.

::::deep[Solution to Exercise 1: HTTP, Kafka or outbox]
| Option | Benefit | Resource | Harm | Reason |
| --- | --- | --- | --- | --- |
| (a) Synchronous HTTP | 2 | 1 | 5 | A slow or dead notification service breaks booking; if the transaction rolls back after the call, the notification is wrong |
| (b) Kafka after commit | 4 | 3 | 3 | A crash between commit and publish loses the event |
| (c) Outbox + relay | 5 | 3 | 1 | The event is written in the same transaction; the relay can resend; consumers must be idempotent and the outbox table needs cleaning |

Pick (c) if the notification matters (payment confirmation); (b) can be acceptable for "nice to have" notifications. Check it against the checklist too: Duplication (the relay may resend, so consumers must dedupe), Order (use `booking_id` as the key if per-booking ordering matters).
::::

### Exercise 2: Apply a separation principle

*Task (paraphrased):* A product detail page must (1) read extremely fast at 20,000 QPS and (2) have exact stock when an order is placed. With one model and one table, the two requirements pull in opposite directions. Use a separation principle to resolve it.

::::deep[Solution to Exercise 2: separate display from ordering]
Separate between parts and the whole, or on condition:

- The "display" part (name, description, images, approximate stock) is served from a cache or read model and may lag by a few seconds.
- The "order" part checks stock on the primary database with a conditional update: `UPDATE stock SET qty = qty - 1 WHERE sku = ? AND qty > 0`.

Users may occasionally see "in stock" and then fail to order, so change the perception too: show "almost gone" when stock is low and give a clear message when the order fails. The fast-reads-vs-exactness trade-off is resolved by not asking one place to do both.
::::

## Remember

- Explain why you settle the top three dimensions and their order before scoring options.
- Tell dimensional from alternative trade-offs, and describe a technology choice by the attributes it prioritises.
- Write down the ideality formula and explain why the denominator matters.
- Know when to pick a sweet spot and when to invest in resolving the trade-off, with an example (TTL vs CDC).
- Name the four separation principles with a software example each, and the new trade-offs separating brings.

## Interview questions

### Junior

:::interview[What is a trade-off? Give a backend example.]{level=junior}
**A trade-off is when improving one aspect means accepting something worse in another.**

Caching, for instance: reads get faster and the database gets lighter, but data can be stale until the TTL expires and there's one more system to run. Or an index: faster reads, but slower writes and more storage.
:::

### Mid

:::interview[How do dimensional and alternative trade-offs differ?]{level=mid}
**Dimensional trade-offs are between quality attributes (problem space); alternative trade-offs are between concrete options (solution space).**

Dimensional: security vs performance, consistency vs availability, scalability vs cost. Alternative: SQL vs NoSQL, monolith vs microservices. Choosing an option places you at a point on the curve between attributes, so when presenting, state the attributes you prioritised before naming the technology.
:::

:::interview[Why do many teams choose "boring technology"?]{level=mid}
**Because familiar technology has known failure modes, while the harms of new technology usually aren't in the comparison table because nobody has hit them yet.**

Familiar technology comes with documentation, tooling and people you can hire. A company only has a few "innovation tokens", so spend them on what differentiates the product. It doesn't mean never using anything new, but there should be a clear reason, an owner to run it and a way back.
:::

### Senior

:::interview[Two seniors on your team disagree on Kafka vs RabbitMQ. How do you handle it?]{level=senior}
**Agree on the top three attributes for this use case first, because the disagreement usually comes from silently different priorities; then score, measure and write an ADR.**

- Example attributes: per-key ordering, replay, latency, operational simplicity.
- Score each option on those attributes and list the harmful effects. If the argument is about numbers, run a PoC with realistic load.
- Record the decision in an ADR with the rejected option and the conditions for revisiting it.
- Still disagreeing: the accountable person (tech lead, architect) decides and the team disagrees and commits.
:::

:::interview[Give an example of a trade-off you "resolved" rather than just picking a balance point.]{level=senior}
**Cache invalidation: instead of choosing a long or short TTL, use CDC on the WAL/binlog to evict cache entries as soon as data changes, keeping a long TTL as a safety net.**

A long TTL means a light database but stale data, a short one the opposite; CDC gives both. Another example: CQRS separates the read and write models so each is optimised on its own. How to tell it: name the coupling that caused the trade-off, how you separated it (in time, in space, parts vs whole), and the new harmful effects the design brought (a CDC pipeline to monitor, eventual consistency).
:::

:::interview[How does the TRIZ ideality formula help you choose an option?]{level=senior}
**Ideality = total benefits / (total resources + total harmful effects); it forces you to look at the denominator.**

An option with a moderate benefit that costs and harms almost nothing (moving a batch job, adding an index) often beats one with a big benefit that adds a whole system. The numbers aren't precise; the value is that everyone has to state their assumptions about cost and harm, especially long-term operational cost.
:::

:::interview[Which trade-off does functional core, imperative shell resolve?]{level=senior}
**The one between fast, easy-to-reason-about tests and the need to do I/O, transactions and read the clock.**

The core holds only pure logic (input → output, no side effects), tested with millisecond unit tests. The thin shell handles I/O and calls the core, so it needs only a few integration tests. It's separation between parts and the whole: each part is rigid (pure, immutable), while the whole can still do stateful work. In Spring: records and static methods for the calculations, a `@Service` that only orchestrates, and an injected `Clock` instead of calling `now()` inside the core.
:::

:::interview[In a system design interview, how do you talk about trade-offs convincingly?]{level=senior}
**Top-down: the conclusion first, then the attributes you prioritised, the price you accept, the failure modes, and the condition that would change the decision.**

For example: "I'd pick X because A and B matter most here; in exchange, C; if QPS goes past N, I'd move to Y." Always mention at least one rejected alternative and why. Never claim "no downsides", and state your assumptions so the interviewer can change one and see how you adapt.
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
