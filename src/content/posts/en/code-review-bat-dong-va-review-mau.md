---
title: "Code review: resolving disagreements (AI reviewers included) and a worked review"
description: "When the reviewer, the author and a review bot disagree: classify the disagreement, move from opinion to measurement (Little's law), escalate, disagree and commit with an ADR, through a case study of a 5-minute fraud-check wait. Which decisions stay human when AI does the first pass, plus a worked review of a Spring Boot booking flow."
date: 2026-11-18
area: work
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [code-review, disagree-and-commit, adr, timeout, spring-boot]
---

> **Code review** series: [1. Goals, process and writing comments](/en/posts/code-review-hieu-qua) · **2. Resolving disagreements and worked reviews**

:::summary
```mermaid
flowchart TD
  A["Disagreement in a PR"] --> K{"What kind?"}
  K -- "taste" --> N["NIT or a CI rule"]
  K -- "measurable assumption" --> D["Measure, PoC"]
  K -- "different priorities" --> E["Context, escalate"]
  D --> F["Disagree and commit + ADR"]
  E --> F
```

- Classify before arguing: taste, a measurable assumption, or different priorities; each has its own fix.
- Two rounds of comments on the same point means a 15-minute talk, with the conclusion written into the MR.
- Little's law: busy threads = request rate × wait time. 200 threads waiting 5 seconds saturate at 40 requests/s.
- An AI reviewer's comment is a reasoned opinion, not a verdict; a human decides and owns it.
- A good `TODO` comment always states a concrete consequence and a fix.

**Read on if:** one of your PRs sat for a week because two people (or a person and a bot) wouldn't agree.
:::

::::sheet
### Steps for resolving a review disagreement
When two people disagree, look for facts instead of trading more opinions. After two comment rounds on the same point, talk directly for 15 minutes.

- Each side restates the other's view until it's right
- Write each option's pros and cons, agree on the team's priority
- Measure or build a PoC when the assumption is testable
- Escalate if needed, then **disagree and commit** and write an ADR

### Counting busy threads with Little's law
By **Little's law**, the number of busy threads equals request rate times wait time. One slow endpoint can take every thread in the service.

| Wait time | Uses all 200 Tomcat threads at |
| --- | --- |
| 5 seconds | 40 requests/second |
| 5 minutes | Under 1 request/second |

### Business timeouts, fail-open and fail-closed
A business timeout is set from the SLA and kept separate from the Redis timeout. The team decides in advance whether to **fail open** or **fail closed** when it expires.

```mermaid
flowchart TD
  A["Waiting for fraud check"] --> B{"Over 2–3 seconds?"}
  B -->|no| C["Return the result"]
  B -->|yes, money| D["Fail closed: PENDING_REVIEW"]
  B -->|yes, minor feature| E["Fail open: skip it"]
```

### Merge-blocking bugs in the booking flow
Code with these bugs still compiles and looks right at a glance, so the reviewer has to look for them.

| Code | Consequence |
| --- | --- |
| Non-`final` fields + `@RequiredArgsConstructor` | NPE on the first request |
| `request_id` without UNIQUE | Retries create duplicate bookings |
| `@SneakyThrows` + `@Transactional` | The transaction still commits on a checked exception |
| Row locks without `ORDER BY` | Possible deadlock |

### How to write a TODO comment
Each `TODO` comment states a concrete consequence and a fix, so the author doesn't have to guess what the reviewer wants.

```text
TODO: the TTL is multiplied by 1000 twice, so a
30-second lock becomes 8 hours. Use Duration
instead of multiplying by hand.
```

### Remember
- Pick the option that fits the team's context.
- Write the conclusion into the MR for later readers.
- Money transactions usually fail closed.
- Send email and Kafka events after commit, using an outbox for events you can't lose.
### Interview points
- What if a review disagreement drags on? → Talk directly, measure, escalate if needed, then write an ADR.
- Why is a slow endpoint dangerous? → Each request holds a thread, so a few requests can use them all.
- Fail open or fail closed? → By risk, payments fail closed and minor features fail open.
### Common mistakes
- Using `spring.data.redis.timeout` as the business wait time.
- Using `LocalDate.now()` in the JVM's time zone, not the homestay's.
- Writing "this isn't great" with no consequence and no fix.
::::

## Case study: a payment PR that waits 5 minutes for a fraud check

A payment PR lets a request wait up to 300,000 ms for a fraud check. The reviewer blocks the merge, the author disagrees, and an AI review bot suggests "raise the timeout to reduce errors". After three comment rounds and 9 days, the PR is still open.

## Three kinds of code review disagreement and how to resolve them

Both sides are arguing from opinion when they need facts or a shared priority. Get the facts first, then settle on a decision the whole team follows, including those who disagreed (disagree and commit), and record it in an ADR.

| Kind of disagreement | Sign | Fix |
| --- | --- | --- |
| Personal taste | naming, loop style | `NIT`, or turn it into a formatter/linter rule |
| Measurable assumption | "slow", "won't handle the load" | measure, load test, small PoC |
| Different priorities | on time or safe, fast or cheap | establish context, escalate, write an ADR |

### When to reply in the MR, talk, measure or escalate

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Reply in the MR | first time, small point, you want a record | two rounds on the same point already |
| 15-minute talk | after two rounds; misunderstood intent | there's no data |
| Measure, PoC | the assumption can be checked in hours | priorities differ: numbers don't answer "what matters more" |
| Escalate | priorities differ and both options are written down | you haven't fully heard the other side |
| Follow the AI bot | the suggestion matches team standards and has a test | it needs context the bot lacks: SLAs, money risk, old ADRs |

## A business timeout in Java with completeOnTimeout

Work it out with Little's law before arguing: Tomcat has 200 worker threads, so if each request waits 5 seconds they run out at 40 requests/s. The team decides on a separate 2-second business timeout that returns `PENDING_REVIEW` when it expires.

```java
@ConfigurationProperties("payment.fraud-check")
record FraudCheckProperties(Duration timeout) {}          // payment.fraud-check.timeout=2s

PaymentStatus pay(PaymentCommand cmd) {
    Verdict verdict = fraudClient.check(cmd)               // CompletableFuture<Verdict>
            .completeOnTimeout(Verdict.UNKNOWN,
                    props.timeout().toMillis(), TimeUnit.MILLISECONDS)
            .join();                                       // waits at most 2 seconds
    return switch (verdict) {
        case APPROVED -> PaymentStatus.APPROVED;
        case REJECTED -> PaymentStatus.REJECTED;
        case UNKNOWN -> PaymentStatus.PENDING_REVIEW;      // fail-closed: unsure means not approved
    };
}
// fraud answers after 100 ms: APPROVED; after 5 seconds: PENDING_REVIEW at 2.1 s
```

Other languages: Go uses `context.WithTimeout`; Node.js uses `AbortSignal.timeout()`.

::::deep[Fail-open or fail-closed, and timeouts borrowed from infrastructure]
- **Fail-open**: let it through when the dependency fails (recommendations, analytics). **Fail-closed**: unsure means no (payments, authorization). This is a business decision, not the bot's.
- The original 300,000 ms was the **Redis client** timeout reused as a business timeout. Infrastructure timeouts (connect, socket read) and business timeouts ("how long can the customer wait") are different numbers and need different names.
- When the person disagreeing is a junior: ask for their reasoning first, let them measure; the decision still goes in the MR.
::::

## Using AI in a code review disagreement

You can ask AI to summarize each side's argument, build a pros-and-cons table, write load test scripts and draft the ADR. People on the team still decide priorities, failure behavior and whether an old ADR stands, and they give the approval.

When an AI joins the debate, check these points:

- [ ] Bot suggestions are treated as `OPTIONAL` comments unless a human reviewer upgrades them to `TODO`.
- [ ] Numbers the AI gives (threads, latency, load) were measured or recomputed.
- [ ] Suggestions like "raise the timeout", "retry more", "fail open" are checked against SLAs and money risk.
- [ ] AI-drafted ADRs list rejected options, reasons and review conditions.

## Exercises

### Exercise 1: Review an agent-written booking flow

An agent opens a PR "Booking v2, tests green" (Spring Boot, PostgreSQL). Find the merge-blocking issues and write `TODO`s with consequences and fixes.

```java
@SneakyThrows
@Transactional                                   // jakarta.transaction.Transactional
public BookingResponse execute(BookingRequest request) {
    if (request.checkin().isBefore(LocalDate.now())) throw new InvalidDatesException();
    List<HomestayAvailability> nights = availabilityRepo.lockNights(   // PESSIMISTIC_WRITE,
            request.homestayId(), request.checkin(), request.checkout()); // no ORDER BY
    Booking booking = bookingRepo.save(Booking.from(request, nights));  // request_id not UNIQUE
    emailService.sendConfirmation(booking);
    kafka.send("booking-created", booking.id());
    return BookingResponse.of(booking);
}
```

::::deep[Solution 1]
| Where | Consequence | Fix |
| --- | --- | --- |
| `@SneakyThrows` + `jakarta.transaction.Transactional` | checked exceptions don't roll back: the transaction **commits** | drop `@SneakyThrows`, or `rollbackOn = Exception.class` |
| Email, Kafka inside the transaction | a failed commit still sends an email for a booking that doesn't exist | `@TransactionalEventListener(AFTER_COMMIT)`; an outbox for events that must not be lost |
| `request_id` not UNIQUE | a client retry creates two bookings | `UNIQUE (request_id)`, return the existing booking on conflict |
| Night locks without `ORDER BY` | overlapping bookings lock in different orders: deadlock, 500 | `ORDER BY ha.date` |
| `LocalDate.now()` | on a UTC server, from midnight to 7 a.m. Vietnam time it accepts a past check-in date | inject a `Clock`, use the homestay's time zone |

Write each row as a `TODO` comment: concrete consequence first, then the fix. Add a `PRAISE` for the one-row-per-night availability table with row locks.
::::

### Exercise 2: Answer a bot that suggests a longer timeout and fail-open

On the payment PR, now with its 2-second timeout, an AI review bot comments: "A 2-second timeout may raise the `PENDING_REVIEW` rate. Suggest raising it to 10 seconds and failing open (`APPROVED`) on timeout so customers aren't blocked." The author wants to follow it. How do you reply?

::::deep[Solution 2]
- Separate two points: **timeout length** is a measurable assumption; **fail-open** is a priority difference.
- Measure: what's the fraud service's p99? If it's 800 ms, 2 seconds is already enough. If every request waits 10 seconds, 200 threads can serve only 20 requests/s.
- Failing open on payments is a money-risk decision: the product owner or tech lead decides, in an ADR. The bot knows nothing about fraud rates or chargeback costs.
- Answer the bot as an `OPTIONAL` comment: thank it, record why you're not doing it, and open a ticket to track the `PENDING_REVIEW` rate on a dashboard.
::::

## Summary

- Classify disagreements: personal taste, measurable assumption, different priorities.
- Two rounds on one point means talking directly; record the conclusion in the MR.
- Use Little's law to calculate a timeout instead of arguing from gut feeling.
- An AI bot is one opinion; humans decide failure behavior and own it.
- A `TODO` states a concrete consequence and a fix.

Further reading: [Effective code review](/en/posts/code-review-hieu-qua).

## Useful phrases for interviews

- "Let's take this offline; after two rounds of comments a quick call is faster."
- "Before we argue, let me make sure I can state your position in my own words."
- "Given our current priority on reliability, I'd go with the fail-closed option."
- "By Little's law, a five-second wait at forty requests per second uses all two hundred Tomcat threads."
- "I disagreed, but once the team decided, I committed to it and we recorded the reasoning in an ADR."
- "Side effects like emails and events belong after the commit, or in an outbox."
- "Today has to be computed in the business's time zone, so we inject a Clock."
