---
title: "Code review: resolving disagreements (AI reviewers included) and two worked reviews"
description: "When the reviewer, the author and a review bot disagree: classify the disagreement, move from opinion to measurement (Little's law), escalate, disagree and commit with an ADR, through a case study of a 5-minute fraud-check wait. Which decisions stay human when AI does the first pass, plus two worked reviews: a Spring Boot booking flow and a Redis distributed lock."
date: 2026-11-18
area: devops-tooling
level: senior
kind: concept
series: backend-advanced
tags: [code-review, disagree-and-commit, adr, timeout, spring-boot]
---

> **Code review** series: [1. Goals, process and writing comments](/en/posts/code-review-hieu-qua) · **2. Resolving disagreements and worked reviews**

:::summary
```mermaid
flowchart TD
  A["Disagreement on a PR"] --> K{"What kind?"}
  K -- "taste" --> N["NIT or a CI rule"]
  K -- "measurable assumption" --> D["Measure, PoC"]
  K -- "different priorities" --> E["Context, escalate"]
  D --> F["Disagree and commit + ADR"]
  E --> F
```

- Classify before arguing: taste, a measurable assumption, or different priorities; each has its own fix.
- After two rounds of comments on one point, talk for 15 minutes and record the outcome on the MR.
- Little's law: busy threads = request rate × wait time. 200 threads, a 5-second wait → 40 requests per second drains them.
- An AI reviewer's comment is a reasoned opinion, not a verdict; a person chooses and owns the decision.
- A good `TODO` comment always states a concrete consequence and the fix.

**Read on if:** one of your PRs has sat for a week because two people (or a person and a bot) wouldn't give way.
:::

::::sheet
### From disagreement to decision
Disagreement is normal; you need a process that moves from **opinions to facts**, then to a decision the team follows. After two comment rounds on one point, talk live for 15 minutes.

- Each side restates the other's view until it's right
- Write pros and cons, set the context the team prioritises
- Measure or build a PoC when the assumption is testable
- Escalate if needed, then **disagree and commit** + ADR

### Measure with Little's Law
**Little's Law**: busy threads = request rate × wait time. One long-waiting endpoint can drain the whole service's threads.

| Wait time | Drains 200 Tomcat threads at |
| --- | --- |
| 5 seconds | 40 requests/second |
| 5 minutes | Under 1 request/second |

### Business timeouts and what happens after
A business timeout must be **its own, set from the SLA**, not borrowed from Redis. Whether to **fail open** or **fail closed** must be a deliberate choice.

```mermaid
flowchart TD
  A["Waiting for fraud check"] --> B{"Over 2–3 seconds?"}
  B -->|no| C["Return the result"]
  B -->|yes, money| D["Fail closed: PENDING_REVIEW"]
  B -->|yes, minor feature| E["Fail open: skip it"]
```

### Traps in the booking review
Six merge-blocking issues hide where the code **"looks like it works"**.

| Code | Consequence |
| --- | --- |
| Non-`final` fields + `@RequiredArgsConstructor` | NPE on the first request |
| `request_id` without UNIQUE | Retries create duplicate bookings |
| `@SneakyThrows` + `@Transactional` | Checked exceptions still commit |
| Row locks without `ORDER BY` | Deadlocks |

### Writing a good TODO comment
Each TODO states the **concrete consequence** and **the fix**, so the author doesn't have to guess what the reviewer wants.

```text
TODO: the TTL is multiplied by 1000 twice, so a
30-second lock becomes 8 hours. Use Duration
instead of multiplying by hand.
```

### Remember
- Pick the option that fits the context, not the "prettiest".
- Write the conclusion into the MR for later readers.
- Money transactions usually fail closed.
- Send email and Kafka events after commit, via outbox.
### Interview points
- A review disagreement drags on? → Talk live, measure, escalate, record an ADR.
- Why is a long-waiting endpoint dangerous? → Little: busy threads = rate × wait.
- Fail open or fail closed? → By risk: money closed, minor features open.
### Common mistakes
- Using `spring.data.redis.timeout` as the business wait time.
- `LocalDate.now()` in the JVM zone, not the homestay's.
- Comments like "this isn't great" with no consequence and no fix.
::::

## 1. The real problem

A payment PR waits up to 300,000 ms for a fraud check. The reviewer blocks it, the author pushes back, and the AI review bot suggests "raise the timeout to reduce errors". Three rounds of comments, 9 days, the PR is still open.

## 2. Why disagreements drag on

**Key idea:** both sides argue **opinions**, when what's needed is **facts** or a shared **priority**.

```mermaid
flowchart LR
  O["Opinion A vs opinion B"] --> R["Comments back and forth"]
  R --> R
  O --> T["Can it be measured?"]
  T -- yes --> M["The measurement decides"]
  T -- no --> P["Context, the person who decides"]
```

| Kind of disagreement | Sign | Fix |
| --- | --- | --- |
| Taste | naming, loop style, import order | `NIT`, or a formatter/linter rule |
| Measurable assumption | "slow", "won't handle the load", "more complex" | measure, load test, a small PoC |
| Different priorities | deadline vs safety, fast vs cheap | establish the context, escalate, record an ADR |

There's now a third party: the AI review bot, very confident and blind to context.

## 3. Mental model

**Key idea:** move from opinions to facts, then to a decision the whole team follows; pick the lightest step that settles the kind of disagreement you have.

Seven steps: listen and restate the other side → write pros and cons → establish the context → pick for the context → measure or build a PoC → escalate → disagree and commit with an ADR.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Reply on the MR | the first round, small points, you need a record | it's the second round on the same point |
| Talk for 15 minutes | after two rounds; misunderstanding about the goal | there are no numbers; talking just makes it louder |
| Measure, PoC | the assumption can be tested in a few hours | priorities differ: numbers can't answer "what matters more" |
| Escalate | priorities differ and both options are written down | you haven't yet heard the other side out |
| Follow the AI bot | the suggestion matches team standards and a test proves it | it needs context the bot lacks: SLA, money risk, an earlier ADR |

## 4. In Java

**Key idea:** the fraud-check case study: measure with Little's law instead of arguing, then split out a 2–3 second business timeout that fails closed.

The payment endpoint sends a command over Kafka to the fraud service, then polls Redis for the result, waiting as long as the **Redis** timeout allows (300,000 ms). Reviewer: a request holds a Tomcat thread for up to 5 minutes. Author: the business needs the answer now.

Measure before arguing: with 200 Tomcat worker threads and a 5-second wait, 40 requests per second exhausts them. Decision: a 2-second business timeout returning `PENDING_REVIEW`; an asynchronous API as the follow-up.

Option (a), a timeout with its own name `payment.fraud-check.timeout=2s`:

```java
@ConfigurationProperties("payment.fraud-check")
record FraudCheckProperties(Duration timeout) {}

PaymentStatus pay(PaymentCommand cmd) {
    Verdict verdict = fraudClient.check(cmd)               // CompletableFuture<Verdict>
            .completeOnTimeout(Verdict.UNKNOWN,
                    props.timeout().toMillis(), TimeUnit.MILLISECONDS)
            .join();                                       // waits at most 2 seconds
    return switch (verdict) {
        case APPROVED -> PaymentStatus.APPROVED;
        case REJECTED -> PaymentStatus.REJECTED;
        case UNKNOWN -> PaymentStatus.PENDING_REVIEW;      // fail closed: don't approve when unsure
    };
}
```

A plain-Java version ran on JDK 21: a fraud answer after 100 ms gives `APPROVED`; after 5 seconds it gives `PENDING_REVIEW` at 2.1 seconds. Other languages: Go uses `context.WithTimeout`; Node.js uses `AbortSignal.timeout()`; C# uses `CancellationTokenSource(TimeSpan)`.

::::deep[Fail open or fail closed, and timeouts borrowed from infrastructure]
:::tradeoff[When the fraud check times out: fail open or fail closed]{level=senior}
| | Fail open: treat a timeout as clean and approve | Fail closed: move to `PENDING_REVIEW` or reject |
| --- | --- | --- |
| Gain | Customers aren't blocked, no revenue lost | Safe for the money |
| Cost | A fraudster only has to slow the fraud service down to get through | Genuine customers wait or get wrongly declined; needs a follow-up path |
| Fits | Secondary features (recommendations, personalisation) | Financial transactions |

Make the choice deliberately and write it down; don't let code default to returning `null` and leave callers to guess.
:::

:::pitfall[A business timeout borrowed from an infrastructure timeout]{level=senior}
`spring.data.redis.timeout` (`spring.redis.timeout` before Spring Boot 3) is the read timeout for **one Redis command**; someone who raises it because the network is flaky unknowingly makes payment requests hold threads hundreds of times longer. Every waiting call needs its own business timeout with an explicit name: `payment.fraud-check.timeout=2s`.
:::

- `completeOnTimeout` only completes the future with a default value; it doesn't cancel the work underneath. A late result still has to be handled (update the transaction that is `PENDING_REVIEW`).
- `join()` still holds the Tomcat thread, but now for at most 2 seconds instead of 5 minutes: by Little's law, 200 threads handle about 100 requests per second in the worst case.
::::

::::deep[Case study details: polling, the load test and the options]
| Step | In this case |
| --- | --- |
| Context | Payment path, p99 target under 2 seconds; "never approve a fraudulent transaction" beats "always answer fast" |
| Measure | 200 Tomcat worker threads: with a 5-second wait, 40 requests per second exhausts them and even health checks time out; with a 5-minute wait, less than one request per second is enough |
| Options | (a) a 2–3 second business timeout returning `PENDING_REVIEW`; (b) an asynchronous API returning `202 Accepted` with an id; (c) `ReplyingKafkaTemplate`; (d) plain HTTP |
| Decision | (a) in this PR, (b) as the follow-up; record an ADR (full version in Exercise 3) |

- Tomcat has 200 worker threads by default; when they run out, every other endpoint of the service times out.
- Polling: sleep between polls, with growing intervals, until a result arrives or time runs out.
- Little's law: work in progress = arrival rate × time in the system. A short load test on staging showed exactly the thread exhaustion.
- (a) is fail-closed: don't approve when unsure. (b) the client polls for status or receives a webhook. (c) is Spring's `ReplyingKafkaTemplate` instead of hand-rolled Redis polling. (d) only if it truly must be synchronous.
- ADR "Fraud-check timeout and behaviour on expiry": the numbers, the reason for fail-closed, and the condition for revisiting it (e.g. when the fraud service's p99 drops below 300 ms).
- `spring.data.redis.timeout` protects a connection; the wait for a business result is a promise to the user.
- Fail open: a fraudster can also wait until the fraud service is overloaded. Fail closed needs a follow-up path: approve asynchronously when the result arrives, or manual review.
- With virtual threads (`spring.threads.virtual.enabled=true`), `server.tomcat.threads.max` has no effect, but a 5-minute wait still holds the connection, pool slots and memory: the business timeout is still needed.
::::

::::deep[The seven steps in detail, terms, and when the other side is a junior]
| # | Step | What to do |
| --- | --- | --- |
| 1 | Listen to both sides | Each side restates the other's argument until the other says "yes, that's my point" |
| 2 | Write pros and cons | Write them down for each option, not just out loud |
| 3 | Establish the context | What the team prioritises now: deadline, reliability, cost, maintainability |
| 4 | Pick for the context | The option that fits the context, not the "most elegant" one |
| 5 | Build a PoC or measure | When the argument hinges on a testable assumption (performance, complexity) |
| 6 | Take it to the team, escalate | The tech lead or solution architect, then the head of engineering |
| 7 | Disagree and commit | The person who disagreed still executes it fully; record an ADR with conditions for revisiting |

- The same choice can be right in one project and wrong in another, so context comes before the choice.
- A PoC (proof of concept) is a small prototype that tests an assumption.
- An ADR (Architecture Decision Record) is a short document stating a decision and why.
- When the other side is a junior you are mentoring, the [mentoring post](/en/posts/mentoring-cho-senior-engineer) covers separating taste from principle, asking for their reasoning first and never winning by job title.
::::

::::deep[Worked review 2: a Redis distributed lock, written as comments]
Every TODO states a **concrete consequence** and **the fix**, so the author doesn't have to guess. The full analysis and rewrite are in [Reviewing a Redis distributed lock](/en/posts/redis-distributed-lock-review); here is just how I'd word the comments.

| Label | Comment |
| --- | --- |
| TODO | The lock value is the constant `1`, `unlock` is an unconditional `DEL`: an expired client deletes someone else's lock. Use a random token and a Lua script that compares it before deleting. |
| TODO | The TTL is multiplied by 1000 twice (at init and in `lock`): a 30-second lock becomes an 8-hour one. Use `Duration` instead of multiplying by hand. |
| TODO | Property names in YAML and code don't match, so the app fails to start. Use `@ConfigurationProperties` with validation. |
| TODO | Multiple keys acquired in parallel with no ordering: two overlapping requests retry forever (livelock). Sort the keys, acquire sequentially. |
| QUESTION | `unlock` runs asynchronously on an unbounded `newCachedThreadPool`, so the caller returns before the lock is released. Is that intended? |
| FYI | A lock on a single Redis node isn't safe across failover. If the lock protects data correctness, you need fencing tokens or the database's own locks. |
::::

::::deep[Terms: livelock and fencing tokens]
- A client whose lock expired can delete another client's lock; the random token is new for every acquisition. Carry the unit in the type instead of multiplying by hand.
- The app fails to start when the property is missing.
- Two requests with overlapping key sets: each holds part and both retry forever.
- Failover is unsafe because replication is asynchronous.
- Livelock: both keep running but neither makes progress.
- Fencing token: an increasing number the storage uses to reject a stale lock holder.
::::

::::deep[References]
Checked November 2026:

- [Spring Boot 3.0 Migration Guide](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide): Redis properties moved from `spring.redis.*` to `spring.data.redis.*`.
- [Spring Boot application properties](https://docs.spring.io/spring-boot/appendix/application-properties/index.html): `server.tomcat.threads.max` defaults to `200` and has no effect when virtual threads are enabled; `spring.data.redis.timeout` is the read timeout.
- [Spring Framework: rolling back a declarative transaction](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html): by default only unchecked exceptions and `Error` roll back; checked exceptions don't unless a rollback rule says so.
- [`CompletableFuture.completeOnTimeout`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html#completeOnTimeout(T,long,java.util.concurrent.TimeUnit)) (since Java 9).
::::

## 5. Working with AI

**Key idea:** AI is good at presenting both sides and drafting the paperwork; people keep the context, the decision and the accountability.

**Hand to AI:** a fair summary of each side's argument (steelman), a pros-and-cons table, a load-test script, a draft ADR.

**People keep:** the team's priorities, behaviour on failure (fail open or fail closed), decisions in earlier ADRs, and the approval.

**Check when AI joins the argument:**

- [ ] A bot suggestion is treated as an `OPTIONAL` comment unless a human reviewer raises it to `TODO`.
- [ ] Numbers the AI gives (threads, latency, load) have been re-measured or recomputed, not copied.
- [ ] "Raise the timeout", "retry more", "fail open" suggestions are checked against the SLA and the money risk.
- [ ] An AI-drafted ADR lists the rejected options, the reasons and the conditions for revisiting.
- [ ] The bot is never the referee: "the AI agrees" is not an argument.

A risk-based checklist for agent-written PRs: [Reviewing AI-written code](/en/posts/duyet-code-ai-viet).

**Sample prompt:**

```text
Here is a review thread between two people on a payment PR (paste the thread).
1. Summarise the strongest argument on each side, at most 5 lines each, taking no side.
2. Point out which claims are measurable assumptions and how to measure them in under 2 hours.
3. Point out which claims are differences in priority that the tech lead must decide.
4. Do not propose a final option.
```

## 6. Exercises for the AI era

**Key idea:** find the merge blockers in code that looks right, choose among proposals, decide when a bot and a person disagree.

### Exercise 1: Review a v2 booking flow an AI wrote

An agent opens a PR "Booking v2 using [Template Method](/en/posts/template-method-va-composition), tests green" for the sample homestay booking project (Spring Boot 3, PostgreSQL). Find the merge blockers and write `TODO`s with consequences and fixes; only the lines the comments need are quoted.

```java
// BookingV2Controller
@RestController
@RequiredArgsConstructor
public class BookingV2Controller {
    private BookingFactory bookingFactory;
```

```java
// BookingFactory
@Service
@RequiredArgsConstructor
public class BookingFactory {   // Abstract Factory
    private final VillaBookingService villaBookingService;
    private HomestayService homestayService;
    private BaseBookingService baseBookingService;
    private ApartmentBookingService apartmentBookingService;
```

```java
// BaseBookingService
private BookingRepository bookingRepository;
private HomestayAvailabilityRepository availabilityRepository;
// ...
@SneakyThrows
@Transactional                       // jakarta.transaction.Transactional
public BookingResponse execute(BookingRequest request) {
    // validate, lock nights, price, save
    sendNotifications(booking);
    postProcess(booking);            // ApartmentBookingService: produce event to Kafka
```

```java
// validateRequest
final var currentDate = LocalDate.now();
if (checkinDate.isBefore(currentDate) || checkinDate.isAfter(checkoutDate)) { ... }
```

```java
// HomestayAvailabilityRepository
@Query("""
    SELECT new HomestayAvailability(ha.homestayId, ha.date, ha.price, ha.status)
    FROM HomestayAvailability ha
    WHERE ha.homestayId = :homestayId AND ha.status = :status
    AND ha.date BETWEEN :checkinDate AND :checkoutDate
    """)
@Lock(LockModeType.PESSIMISTIC_WRITE)
List<HomestayAvailability> findAndLockHomestayAvailability(...);
```

Plus: the `booking` table has a `request_id text not null` column with **no** UNIQUE constraint; `DiscountService` returns the discount as a negative amount (`subtotal × -0.05`); `PricingService` has two identical `calculate` overloads.

::::deep[Answer to Exercise 1: six merge-blocking comments]
The six merge-blocking comments, in order of severity:

| # | Where | Problem → consequence | Suggestion |
| --- | --- | --- | --- |
| 1 | `BookingV2Controller`, `BookingFactory`, `BaseBookingService` | Fields not `final`, so `@RequiredArgsConstructor` skips them: the first request to `/api/v2/bookings` NPEs at `bookingFactory.build` | `private final`, a `@SpringBootTest`, the ArchUnit rule ([part 1, section 4](/en/posts/code-review-hieu-qua)) |
| 2 | `booking.request_id` | No UNIQUE: a retry creates two bookings | `UNIQUE (request_id)`, return the existing booking on a duplicate ([Idempotency](/en/posts/idempotency-trong-he-thong-phan-tan)) |
| 3 | `execute`, `postProcess` | Email and Kafka sent **inside** the transaction: a failed commit still sends the email | Outbox, `@TransactionalEventListener(AFTER_COMMIT)` ([Spring events](/en/posts/observer-pattern-va-spring-event)) |
| 4 | `@SneakyThrows` + `jakarta.transaction.Transactional` | A checked exception doesn't roll back: the transaction still **commits** | Drop `@SneakyThrows`, or `rollbackOn = Exception.class` |
| 5 | The night-locking query | No `ORDER BY ha.date`: rows locked in different orders, deadlock, a 500 | Add `ORDER BY` ([locking](/en/posts/transaction-isolation-locking)) |
| 6 | `validateRequest` | `LocalDate.now()` in the JVM's zone: accepts check-ins on past dates | Inject a `Clock`, compute in the homestay's zone |
::::

::::deep[The six TODO comments in detail]
1. The app still starts. I checked with Lombok 1.18.42: a class with no `final` fields gets an empty constructor, so Spring injects nothing. NPE is NullPointerException.
2. A client retries on a flaky network or a double click. On a live table, build the index `CONCURRENTLY`.
3. If the commit fails, the guest has an email for a booking that doesn't exist. Move sending after the commit and a crash in between loses the event, so the Kafka event needs an outbox.
4. By default only unchecked exceptions roll back; a checked exception sneaked out via `@SneakyThrows` commits even though the method failed. This is `jakarta.transaction.Transactional`, not Spring's annotation; the attribute is `rollbackOn`.
5. Two bookings with partially overlapping ranges can lock rows in different orders. Postgres aborts one with `deadlock detected`. `ORDER BY` makes every transaction lock in the same order.
6. With servers on UTC, between midnight and 7 a.m. Vietnam time the server's "today" is still yesterday.
- `ZoneId.systemDefault()` is usually UTC in a container. Business rules tied to a place: check-in dates, delivery dates, payment deadlines.
- `PricingService`: one overload takes a `homestay` it never uses.
::::

::::deep[Non-blocking comments: QUESTION, OPTIONAL, NIT, FYI, PRAISE]
- **QUESTION** (the night-locking query): `SELECT new HomestayAvailability(...)` is a constructor expression (JPQL building new objects from columns), so the results are new objects, not entities managed by the persistence context. That means `saveAll(aDays)` will `merge` each row (an extra SELECT per night), and I'm not sure Hibernate applies `FOR UPDATE` to this kind of query at all. Have you checked the SQL log? If the constructor expression isn't needed, `SELECT ha FROM HomestayAvailability ha ... ORDER BY ha.date` gives you both the lock and dirty checking (Hibernate detects changed fields and writes them back).
- **OPTIONAL** (`BookingFactory.build` and `validateHomestay`): the homestay is loaded twice per request. You could pass the loaded homestay into the service.
- **NIT** (`PricingService`): two identical `calculate` overloads, and the one taking `homestay` ignores it. Delete one.
- **NIT** (`DiscountService`): a negative discount added to the subtotal is easy for the next person to flip; the result isn't rounded either (`100.00 × -0.05 = -5.0000`). Suggest a non-negative discount and `setScale` per currency.
- **FYI** (`BookingFactory`): the comment says "Abstract Factory" but the class just picks a bean by type, i.e. a simple factory. `BookingServiceSelector` would be less misleading; the `default` branch also sends any new listing type down the default path silently.
- **PRAISE**: one availability row per night plus row locks is the right design for this problem (overlap checks become row counts, prices per night), and logging the `request_id` at every step makes tracing easy.
::::

::::deep[The time-zone trap in `validateRequest`]
:::pitfall[LocalDate.now() uses the JVM's time zone, not the business's]{level=mid}
`LocalDate.now()` uses `ZoneId.systemDefault()`, which can differ between dev machines, CI and production. Business rules tied to a place compute "today" in that place's zone: `LocalDate.now(clock.withZone(homestay.zone()))`.

Inject a `Clock` (`Clock.systemUTC()` in production, `Clock.fixed(...)` in tests) to test around midnight.
:::
::::

::::deep[Why side effects must leave the transaction]
:::pitfall[Sending emails and publishing events inside the transaction]{level=senior}
External side effects (email, SMS, Kafka, webhooks) inside a `@Transactional` method run **before** you know whether the transaction will commit. If the commit fails (a deadlock, a constraint violation, a timeout), the outside world has been told about data that doesn't exist, and you can't take it back.

Work you can lose: move it after the commit (`@TransactionalEventListener(AFTER_COMMIT)`). Work you can't: use a transactional outbox (write the event to a table in the same transaction, a relay publishes it later).
:::
::::

::::deep[After the review: runnable Java code and test results]
After applying the comments, the core looks like this (plain Java, with the database simulated by maps so it runs with `java ReviewedBooking.java`):

```java
static final class BookingService {
    private static final int MAX_NIGHTS = 365;
    private static final BigDecimal LONG_STAY_RATE = new BigDecimal("0.05");

    private final FakeDb db;        // final: constructor injection, Lombok would include it
    private final Clock clock;      // injected so tests control "today"

    BookingService(FakeDb db, Clock clock) { this.db = db; this.clock = clock; }

    /** In Spring: @Transactional(rollbackFor = Exception.class) on the public method. */
    synchronized Booking book(BookingRequest r) {
        Booking existing = db.bookingsByRequestId.get(r.requestId());
        if (existing != null) return existing;                      // retry of the same request

        Homestay h = db.homestays.get(r.homestayId());
        if (h == null) throw new BusinessException("HOMESTAY_NOT_FOUND");
        LocalDate todayAtHomestay = LocalDate.now(clock.withZone(h.zone()));
        if (r.checkin().isBefore(todayAtHomestay) || !r.checkin().isBefore(r.checkout()))
            throw new BusinessException("DATES_INVALID");
        if (r.guests() <= 0 || r.guests() > h.maxGuests()) throw new BusinessException("GUESTS_INVALID");
        long nights = Duration.between(r.checkin().atStartOfDay(), r.checkout().atStartOfDay()).toDays();
        if (nights > MAX_NIGHTS) throw new BusinessException("NIGHTS_INVALID");

        // SELECT ... FOR UPDATE ... ORDER BY date: a sorted range, so two bookings lock in the same order
        SortedMap<LocalDate, BigDecimal> range = db.freeNights.subMap(r.checkin(), r.checkout());
        if (range.size() < nights) throw new BusinessException("HOMESTAY_BUSY");

        BigDecimal subtotal = range.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal discount = nights >= 3
                ? subtotal.multiply(LONG_STAY_RATE).setScale(2, RoundingMode.HALF_EVEN)
                : BigDecimal.ZERO.setScale(2);
        var booking = new Booking(db.nextId++, r.requestId(), h.id(), r.checkin(), r.checkout(),
                subtotal, discount, subtotal.subtract(discount));

        new ArrayList<>(range.keySet()).forEach(db.freeNights::remove);        // mark nights BOOKED
        if (db.bookingsByRequestId.putIfAbsent(r.requestId(), booking) != null) // UNIQUE(request_id)
            throw new IllegalStateException("duplicate request_id");
        db.outbox.add(new OutboxEvent("BookingCreated", booking.id()));         // same transaction
        return booking;                                                        // email/Kafka: relay reads outbox
    }
}
```

The checks that run with it, with the clock fixed at `2026-11-30T18:00Z` (already 1 a.m. on 1 December in Vietnam):

```
PASS subtotal of 3 nights = 99.99
PASS 5% long-stay discount rounded to cents = 5.00
PASS total = 94.99
PASS same request_id returns the first booking
PASS retry does not emit a second event
PASS overlapping booking rejected with HOMESTAY_BUSY
PASS check-in 2026-11-30 rejected: it is already Dec 1 in Vietnam
```

The `synchronized` only simulates a transaction in a single-process demo. In the real system, correctness comes from the database's row locks and the UNIQUE constraint, not from a JVM lock (several instances run in parallel).
::::

### Exercise 2: Choose among three solutions an AI proposed

**Task:** given an array of lowercase strings (up to 10^4 strings, each up to 100 characters), group the strings that are anagrams of each other, in any order. For example `["eat","tea","tan","ate","nat","bat"]` gives `[eat, tea, ate]`, `[tan, nat]`, `[bat]`; `[""]` gives `[[""]]`. An AI offered the three solutions below for the same task. Pick the one to merge and write labelled comments for all three.

```java
// Solution A: compare every pair
static List<List<String>> pairwise(String[] words) {
    List<List<String>> groups = new ArrayList<>();
    boolean[] used = new boolean[words.length];
    for (int i = 0; i < words.length; i++) {
        if (used[i]) continue;
        List<String> g = new ArrayList<>(List.of(words[i]));
        for (int j = i + 1; j < words.length; j++) {
            if (!used[j] && isAnagram(words[i], words[j])) { g.add(words[j]); used[j] = true; }
        }
        groups.add(g);
    }
    return groups;
}

// Solution B: key = sorted characters
static List<List<String>> bySortedKey(String[] words) {
    Map<String, List<String>> groups = new HashMap<>();
    for (String w : words) {
        char[] cs = w.toCharArray();
        Arrays.sort(cs);
        groups.computeIfAbsent(new String(cs), k -> new ArrayList<>()).add(w);
    }
    return new ArrayList<>(groups.values());
}

// Solution C: key = sum of character codes
static List<List<String>> bySumKey(String[] words) {
    Map<Integer, List<String>> groups = new HashMap<>();
    for (String w : words) groups.computeIfAbsent(w.chars().sum(), k -> new ArrayList<>()).add(w);
    return new ArrayList<>(groups.values());
}
```

::::deep[Answer to Exercise 2: results and a comment on each solution]
I ran all three (plus a fourth that uses a 26-letter count array as the key) on the example and on 10,000 random strings of 1–8 characters (7,630 groups):

```
[[eat, tea, ate], [bat], [tan, nat]]
[[]] [[a]]
sum-key bug on [ad, bc]: [[ad, bc]]
groups: 7630
count key agrees: true
pairwise agrees:  true
round 2: pairwise 219 ms, sorted 1 ms, counts 1 ms
```

Comments:

- **A** — **PRAISE** correct and readable, and `isAnagram` uses a count array, O(k). **TODO** it's O(n²·k): with n = 10^4 that's about 5×10^7 comparisons. I measured 219 ms with short strings, but 100-character strings will be much slower, and it grows quadratically with the input. Suggest grouping by key in a `HashMap` to get O(n·k log k) or O(n·k).
- **B** — **PRAISE** O(n·k log k), short, and correct for any characters (not just a–z). **OPTIONAL** with small k (≤ 100) this is already the solution to pick; a 26-letter count key only pays off for large k.
- **C** — **TODO** wrong: two strings with different letters can have the same sum (`"ad"` and `"bc"` are both 197), so they get grouped together. A hash (the sum) is only a necessary condition; a map key has to be a **canonical form** (one value that uniquely identifies the group) that uniquely identifies the group, like the sorted string or the count array. Add a test with `["ad","bc"]`.
::::

### Exercise 3: The review bot and the author both want to fail open

After the case-study PR moves to a 2-second timeout, the AI review bot comments: "Suggest failing open on timeout: payment success rate goes up about 3%". The author agrees. You're the tech lead: decide, and write a short ADR.

::::deep[Answer to Exercise 3: keep fail-closed, ADR-017]
Keep fail-closed. The 3% may be right, but the bot doesn't know the context: this is a money path, and failing open hands fraudsters a way in, which is to slow the fraud service down. To raise the success rate without opening that door, process `PENDING_REVIEW` quickly when the late result arrives. Write it down so the argument doesn't restart next time:

```markdown
# ADR-017: Fraud-check timeout on the synchronous payment path

Status: Accepted (2026-11-18)

## Context
POST /payments/sync waits for the fraud service's result over Kafka. The wait currently comes from
spring.data.redis.timeout (300 s). The endpoint's p99 target is 2 s; Tomcat has 200 worker threads.

## Decision
- A separate business timeout: payment.fraud-check.timeout = 2s.
- On expiry: return PENDING_REVIEW (fail-closed); never approve the transaction.
- Late results are processed asynchronously and update the transaction.

## Options considered
- Keep the 300 s wait: threads run out at about 1 request/s when the fraud service is slow.
- Fail-open on expiry: risk of approving fraud, not acceptable.
- Asynchronous API (202 + webhook): the right direction, needs client changes, planned for next quarter.

## Consequences
- Some transactions move to PENDING_REVIEW when the fraud service is slow; we need a dashboard for that rate.
- Revisit when the fraud service's p99 is under 300 ms or when the asynchronous API ships.
```
::::

## Remember

- [ ] Classify the disagreement (taste, measurable, different priorities), then take the lightest step that settles it.
- [ ] Two rounds of comments on one point: talk for 15 minutes, record the outcome on the MR.
- [ ] Little's law: busy threads = request rate × wait time; work out when the thread pool drains.
- [ ] Keep business timeouts separate from infrastructure timeouts; choose fail open or fail closed deliberately.
- [ ] Spot the Spring traps: non-`final` fields, `@SneakyThrows` with `@Transactional`, `LocalDate.now()`.
- [ ] Treat an AI reviewer's comment as an opinion to check; never let the bot referee.

## Useful phrases for interviews

- "Let's take this offline; after two rounds of comments a quick call is faster."
- "Before we argue, let me make sure I can state your position in my own words."
- "Given our current priority on reliability, I'd go with the fail-closed option."
- "By Little's law, a five-second wait at forty requests per second uses all two hundred Tomcat threads."
- "I disagreed, but once the team decided, I committed to it and we recorded the reasoning in an ADR."
- "Side effects like emails and events belong after the commit, or in an outbox."
- "Today has to be computed in the business's time zone, so we inject a Clock."
