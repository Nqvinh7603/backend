---
title: "@EventListener vs @TransactionalEventListener: what's the difference, and when do you use Kafka instead?"
level: mid
access: pro
order: 230
tags: [spring, events, transaction, kafka]
posts: [observer-pattern-va-spring-event]
related: [observer-pattern-pitfalls, ddd-bounded-context-integration]
---

## Short answer

`@EventListener` runs right when the event is published, synchronously, inside the publisher's transaction — a listener failure can roll back the whole operation, and the listener may react to data that later rolls back. `@TransactionalEventListener` (default `AFTER_COMMIT`) runs only after the transaction commits successfully. Spring events suit reactions inside the same service that can be lost; when the reaction lives in another service or must be durable, use Kafka via an outbox.

## Deep dive

```java
@Transactional
public Booking book(BookCmd cmd) {
    var b = repo.save(Booking.from(cmd));
    events.publishEvent(new BookingCreated(b.id()));
    return b;
}

@TransactionalEventListener(phase = AFTER_COMMIT)
@Async   // don't block the request
void sendEmail(BookingCreated e) { mailer.confirm(e.bookingId()); }
```

| | `@EventListener` | `@TransactionalEventListener` |
|---|---|---|
| Runs | Immediately on publish | After a transaction phase (`AFTER_COMMIT`, `AFTER_ROLLBACK`, `BEFORE_COMMIT`...) |
| Listener failure | Propagates to publisher, may roll back | Doesn't affect the finished commit |
| No transaction | Still runs | Skipped by default (unless `fallbackExecution = true`) |

Trap: in `AFTER_COMMIT` the original transaction is over; to write to the DB you need a new one (`@Transactional(propagation = REQUIRES_NEW)` or `@Async`). And if the app crashes right after commit, the event is gone — no retry.

### Spring event or Kafka?
- **Spring events**: decouple modules in one application, for reactions that can be redone or lost (cache eviction, metrics, non-critical emails).
- **Kafka**: reactions in other services, needing durability, retries, many independent consumers, replay. Don't send to Kafka directly inside a DB transaction (dual write: events for rolled-back bookings, or lost events after a crash post-commit). Use a **transactional outbox**: write the event to an `outbox` table in the same transaction, and a relay/Debezium pushes it to Kafka.

## Tips & follow-ups

- Spring Modulith has an event publication registry: it stores published events until listeners complete, essentially an in-process outbox.
- Common follow-up: ordering multiple listeners? Use `@Order`.
- Senior angle: state the delivery guarantees (at-most-once for Spring events vs at-least-once for outbox + Kafka) and require idempotent listeners.
- **Common misconception:** "`@TransactionalEventListener` guarantees events aren't lost." It only guarantees it won't run for rolled-back transactions; a crash still loses it.
