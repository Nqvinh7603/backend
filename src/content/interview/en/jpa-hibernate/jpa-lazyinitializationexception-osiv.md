---
title: "When does LazyInitializationException occur? What is open-session-in-view and why turn it off?"
level: mid
access: pro
order: 530
subtopic: queries-performance
tags: [lazy-loading, osiv, spring-boot]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa-phan-2, loi-thuong-gap-spring-boot-va-cach-debug]
related: [jpa-fetch-type-lazy-vs-eager, jpa-n-plus-one-problem, jpa-entity-vs-dto-api-response]
quiz:
  question: "After turning OSIV off, an API returning `Order` hits `LazyInitializationException` on `items`. What is the right fix?"
  options:
    - "Load `items` in the service with `JOIN FETCH`, then map to a DTO"
    - "Switch `items` to `FetchType.EAGER`"
    - "Enable `hibernate.enable_lazy_load_no_trans`"
    - "Turn `spring.jpa.open-in-view` back on for that endpoint"
  answer: 0
  why: "The right fix is loading the data inside the transaction. EAGER causes N+1 everywhere, while `enable_lazy_load_no_trans` and OSIV just hide the bug with hidden queries outside the transaction."
  wrong:
    - "EAGER loads `items` everywhere `Order` is used, even where it is not needed, and still causes N+1 on list queries."
    - "This flag opens a new session for each lazy access, hiding the error behind unseen queries that run outside a transaction."
    - "`open-in-view` is an app-wide setting, not per endpoint, and it brings the hidden N+1 queries back."
---

## Short answer

**`LazyInitializationException`** happens when code touches a LAZY relation **after the database session has closed**, usually while Jackson turns the object into JSON. **OSIV** keeps the session open for the whole request to hide the error, at the cost of **hidden N+1**; turn it off.

```mermaid
flowchart TD
  S["service opens a transaction"] --> Q{"All needed data loaded?"}
  Q -->|"yes: JOIN FETCH, DTO"| OK["return JSON safely"]
  Q -->|"no"| J["Jackson touches LAZY<br/>after the session closed"]
  J --> E["LazyInitializationException"]
```

**3 points to say:**

1. The real fix: load everything inside the transaction.
2. Turn OSIV off: `spring.jpa.open-in-view=false`.
3. Switching to EAGER is the wrong fix.

## 1. How does the error happen?

Like borrowing a library book: once you have left the library, nobody can fetch the appendix for you.

```java
@Transactional
public Order find(Long id) { return repo.findById(id).orElseThrow(); }   // session closes on return

order.getItems().size();   // in the controller: LazyInitializationException
```

## 2. What is the right fix?

- `JOIN FETCH` or `@EntityGraph` for queries that need the relation.
- Query straight into a DTO (projection).
- Map to a DTO in the service, inside the transaction.

## 3. Why is OSIV harmful?

- **Hidden N+1**: queries run during serialization, invisible from the service.
- **Connection exhaustion**: a connection is held for the whole request; HikariCP has only 10 by default.
- Spring Boot **turns OSIV on by default**, so you must turn it off yourself.

## Follow-up questions

- **How do you turn OSIV off in an old project?** Add query-count tests, fix each failing endpoint, then turn it off.
- **What about `enable_lazy_load_no_trans`?** It opens a new connection for every hidden load; an anti-pattern.
- **Trap:** "Turning OSIV on fixes this error." It only turns the error into a performance problem.
