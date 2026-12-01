---
title: "@EventListener vs @TransactionalEventListener: what's the difference, and when do you use Kafka instead?"
level: mid
access: pro
order: 430
subtopic: aop-proxy
tags: [spring, events, transaction, kafka]
posts: [observer-pattern-va-spring-event]
related: [observer-pattern-pitfalls, ddd-bounded-context-integration]
quiz:
  question: "Inside a `@Transactional` `placeOrder()`, you publish an event; a listener sends an email. The transaction then rolls back. Which listener already sent the email?"
  options:
    - "A default `@TransactionalEventListener`, since it runs right at publish"
    - "Neither: Spring cancels events when the transaction rolls back"
    - "Both, since a published event cannot be taken back"
    - "An `@EventListener`, since it runs right at publish, before commit"
  answer: 3
  why: "`@EventListener` runs synchronously at publish time, so the email is out even though the data rolled back. `@TransactionalEventListener` defaults to `AFTER_COMMIT`, so it does not run on rollback."
---

## Short answer

**`@EventListener`** runs **as soon as the event is published, inside the same transaction**; **`@TransactionalEventListener`** (default `AFTER_COMMIT`) **runs only after commit**. If the reaction lives in another service or **must be durable**, use **Kafka via an outbox**.

```mermaid
flowchart TD
  T["Transaction: save order"] -->|"publish event"| E["@EventListener<br/>runs now, inside tx"]
  T -->|"after commit"| A["@TransactionalEventListener<br/>AFTER_COMMIT"]
  A -->|"crash: event lost"| K["Needs durability: outbox + Kafka"]
```

**3 points to say:**

1. **`@EventListener`** is synchronous and inside the transaction: a listener error can **roll back the business work**, and it may react to data that is later rolled back.
2. **`@TransactionalEventListener`** runs **after commit**, but if the app crashes the **event is still lost**.
3. Same service and losable: Spring events; another service or must be durable: **outbox + Kafka**.

## 1. What does the code look like?

```java
@Transactional
public Booking book(BookCmd cmd) {
    var b = repo.save(Booking.from(cmd));
    events.publishEvent(new BookingCreated(b.id()));
    return b;
}

@TransactionalEventListener(phase = AFTER_COMMIT)
@Async   // doesn't block the request
void sendEmail(BookingCreated e) { mailer.confirm(e.bookingId()); }
```

## 2. How do the two listeners differ?

| Criterion | `@EventListener` | `@TransactionalEventListener` |
|---|---|---|
| Runs | immediately on publish | after a transaction phase (`AFTER_COMMIT`, `AFTER_ROLLBACK`, `BEFORE_COMMIT`...) |
| Listener failure | propagates to the publisher, may roll back | doesn't affect the finished commit |
| No transaction | still runs | skipped by default (unless `fallbackExecution = true`) |

## 3. What are the `AFTER_COMMIT` traps?

- **The original transaction is over**: writing to the DB needs a new one (`@Transactional(propagation = REQUIRES_NEW)` or `@Async`).
- **A crash right after commit**: the event is gone, **with no retry**.

## 4. Spring events or Kafka?

| Criterion | Spring events | Kafka |
|---|---|---|
| Scope | within one application | across services |
| Durable | no | yes, with retry and replay |
| Consumers | in-process listeners | many independent consumers |
| Fits | cache eviction, metrics, non-critical emails | business actions that must happen |

**Don't send to Kafka directly inside a DB transaction** (dual write: events for bookings that rolled back, or lost events on a crash after commit). Use a **transactional outbox**: write the event to an `outbox` table in the same transaction, and a relay/Debezium pushes it to Kafka.

## Follow-up questions

- **Is there an in-process near-outbox?** Spring Modulith's event publication registry stores events until listeners complete.
- **Ordering multiple listeners?** Use `@Order`.
- **Delivery guarantees?** Spring events are at-most-once; outbox + Kafka is at-least-once, so listeners must be idempotent.
- **Trap:** "`@TransactionalEventListener` guarantees no lost events." It only skips rolled-back transactions; a crash still loses them.
