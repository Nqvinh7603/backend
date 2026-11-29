---
title: "@EventListener vs @TransactionalEventListener: what's the difference, and when do you use Kafka instead?"
level: mid
access: pro
order: 460
subtopic: structural-behavioral-patterns
tags: [spring, events, transaction, kafka]
posts: [observer-pattern-va-spring-event]
related: [observer-pattern-pitfalls, ddd-bounded-context-integration]
---

## Short answer

**`@EventListener`** runs **as soon as the event is published**, synchronously, **inside the publisher's transaction**: a listener failure can roll back the whole operation, and the listener may react to data **that later gets rolled back**. **`@TransactionalEventListener`** (`AFTER_COMMIT` by default) **runs only once the transaction has committed**. Spring events fit reactions **within the same service that can be lost**; for reactions in other services or that **must be durable**, use **Kafka via an outbox**.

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

## Summary

- `@EventListener`: immediate, inside the transaction.
- `@TransactionalEventListener`: after commit (by default).
- `AFTER_COMMIT` still loses events on a crash.
- Durable, cross-service: outbox + Kafka.

## Follow-up questions

- **Is there an in-process near-outbox?** Spring Modulith's event publication registry stores events until listeners complete.
- **Ordering multiple listeners?** Use `@Order`.
- **Delivery guarantees?** Spring events are at-most-once; outbox + Kafka is at-least-once, so listeners must be idempotent.
- **Trap:** "`@TransactionalEventListener` guarantees no lost events." It only skips rolled-back transactions; a crash still loses them.
