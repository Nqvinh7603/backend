---
title: "@EventListener vs @TransactionalEventListener: what's the difference, and when do you use Kafka instead?"
level: mid
access: pro_only
order: 430
subtopic: aop-proxy
tier: extended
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
  wrong:
    - "By default it waits for `AFTER_COMMIT`, so on rollback it never runs and sends no email."
    - "Spring cancels nothing: the `@EventListener` already ran at the publish line, before the rollback happened."
    - "Only the `@EventListener` ran. The `@TransactionalEventListener` waits for a commit that never comes."
---

## Short answer

**`@EventListener`** runs **right at publish, inside the same transaction**; **`@TransactionalEventListener`** (default `AFTER_COMMIT`) **runs only after commit**. For other services or events that **must not be lost**, use **Kafka via an outbox**.

```mermaid
flowchart TD
  T["Transaction: save order"] -->|"publish event"| E["@EventListener<br/>runs now, inside tx"]
  T -->|"after commit"| A["@TransactionalEventListener<br/>AFTER_COMMIT"]
  A -->|"crash: event lost"| K["Needs durability: outbox + Kafka"]
```


**3 points to say:**

1. `@EventListener` runs immediately, before commit.
2. `AFTER_COMMIT` runs after commit; a crash still loses it.
3. Other services or durability: outbox + Kafka.

## 1. Where do they differ?

Like sharing good news: `@EventListener` phones everyone the moment you submit the application (wrong if it gets rejected), `@TransactionalEventListener` waits for the result.

| | `@EventListener` | `@TransactionalEventListener` |
|---|---|---|
| Runs | At publish | After commit |
| Transaction rolls back | Already ran | Doesn't run |
| Listener error | Can roll back the business work | Doesn't affect the commit |

## 2. What does the code look like?

```java
@Transactional
public Booking book(BookCmd cmd) {
    var b = repo.save(Booking.from(cmd));
    events.publishEvent(new BookingCreated(b.id()));
    return b;
}
@TransactionalEventListener @Async
void sendEmail(BookingCreated e) { mailer.confirm(e.bookingId()); }
```

## 3. When Kafka?

- **Spring events**: within one app, fine to lose (cache eviction, non-critical email).
- **Kafka**: between services, must be durable and retryable.

Don't send to Kafka **inside the DB transaction**; write the event to an **outbox** table in the same transaction, then a separate process pushes it to Kafka.

## Follow-up questions

- **Durable within one app?** Spring Modulith stores events until listeners finish.
- **An `AFTER_COMMIT` listener needs to write to the DB?** It must open a new transaction (`REQUIRES_NEW`).
- **Trap:** "`@TransactionalEventListener` guarantees no lost events." A crash right after commit still loses it.
