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

It happens when code touches a LAZY relation after the session has closed, usually while Jackson builds the JSON. OSIV keeps the session open to hide the error, at the price of hidden N+1, so turn it off.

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

## 1. Accessing a LAZY relation after the session closes

The log says `LazyInitializationException` on `Order.items`, yet the stack trace points at the controller or Jackson. The service had already returned:

```java
@Transactional
public Order find(Long id) { return repo.findById(id).orElseThrow(); }   // session closes on return

order.getItems().size();   // in the controller: LazyInitializationException
```

`findById` only read the order table and left `items` to be loaded when someone asks. By the time the controller asks, the session has closed with the transaction and `items` can no longer be read from the DB.

## 2. Load `items` inside the transaction with `JOIN FETCH`

Write a query with `JOIN FETCH o.items` or add `@EntityGraph`, then map to a DTO inside the `@Transactional` method. The controller gets a complete `record` with nothing left to load. For a read-only API, querying straight into a DTO is shorter still.

Making `items` EAGER also removes the error, but from then on every place that reads an `Order` has to load `items`, and list queries turn into N+1.

## 3. OSIV hides the error and holds connections too long

Spring Boot enables open-session-in-view by default and prints a warning about it at startup. While it is on, the session lives until the request ends, so Jackson touching a LAZY relation runs another SELECT that you can't see by reading the service.

The request also holds its connection from the first SQL statement until the response is done. HikariCP has 10 connections by default, so 10 slow requests are enough to make the 11th wait.

## Follow-up questions

- **How do you turn OSIV off in an old project?** Turn it off in the test environment first so the errors surface, fix each endpoint, add query-count tests, then do it in production.
- **What about `enable_lazy_load_no_trans`?** Every LAZY access opens a temporary session and takes another connection. Avoid it.
- **Trap:** Turning OSIV back on stops the exception, but the N+1 returns and this time nothing tells you.
