---
title: "@EventListener vs @TransactionalEventListener: what's the difference, and when do you use Kafka instead?"
level: mid
access: pro_only
order: 460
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

`@EventListener` runs at publish time, inside the same transaction. `@TransactionalEventListener` waits for the commit by default. If an event must not be lost, write it to an outbox and send it through Kafka.

```mermaid
flowchart TD
  T["Transaction: save order"] -->|"publish event"| E["@EventListener<br/>runs now, inside tx"]
  T -->|"after commit"| A["@TransactionalEventListener<br/>AFTER_COMMIT"]
  A -->|"crash: event lost"| K["Needs durability: outbox + Kafka"]
```

**3 points to say:**

1. `@EventListener` runs before commit.
2. `AFTER_COMMIT` runs after commit; a crash still loses it.
3. Other services or durability: outbox + Kafka.

## 1. The email went out but the transaction rolled back

A customer books, `book()` saves the booking and publishes `BookingCreated`, then the commit fails. With `@EventListener`, the confirmation email has already gone out for a booking that isn't in the DB. This listener runs synchronously at the publish line, so an exception inside it can also roll back the booking.

## 2. Sending the email after commit with `@TransactionalEventListener`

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

Spring holds the event until the commit is done, then calls `sendEmail`; on rollback it skips the call. A mail server failure at this point can't touch the saved booking. `@Async` moves the sending to another thread so the user doesn't wait for it.

## 3. Choosing Spring events or Kafka with an outbox

A Spring event lives only in one app's memory. That suits work you can afford to lose, such as clearing a cache or sending a minor email. When another service needs the event, or it must be retried until it succeeds, use Kafka.

Sending to Kafka inside the DB transaction brings back the problem from section 1: the message is out and the DB rolls back. So write the event to an outbox table in the same transaction, and let a separate process read that table and push to Kafka.

## Follow-up questions

- **Is there a durable option within one app?** Spring Modulith stores the event in the DB until its listener finishes.
- **What if an `AFTER_COMMIT` listener needs to write to the DB?** Open a new transaction with `REQUIRES_NEW`, because the old one has already committed.
- **Trap:** `@TransactionalEventListener` can still lose events. If the app crashes right after the commit, the booking is there but the email never goes out.
