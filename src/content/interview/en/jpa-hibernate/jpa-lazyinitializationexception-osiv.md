---
title: "When does LazyInitializationException occur? What is open-session-in-view and why turn it off?"
level: mid
access: free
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
---

## Short answer

**`LazyInitializationException`** happens when code touches an unloaded LAZY relation **after the persistence context has closed**, usually while Jackson serializes. **OSIV** keeps the context open for the whole request so the error "disappears", at the cost of **hidden N+1** and **connections held longer**; turn it off.

```mermaid
flowchart TD
  R["request arrives"] --> S["service opens transaction"]
  S --> Q{"LAZY relations<br/>fully loaded?"}
  Q -->|"yes: JOIN FETCH, DTO"| OK["safe JSON response"]
  Q -->|"no"| J["Jackson touches LAZY<br/>after context closed"]
  J --> E["LazyInitializationException"]
```

**3 points to say:**

1. The real fix is **loading enough inside the transaction**: `JOIN FETCH`, `@EntityGraph`, a DTO projection, or mapping to a DTO in the service.
2. **OSIV** hides the error behind **hidden N+1** and holds a connection for the whole request (HikariCP defaults to 10); EAGER or `enable_lazy_load_no_trans` are wrong fixes too.
3. Spring Boot **enables OSIV by default**; turn it off with **`spring.jpa.open-in-view=false`**.

## 1. How does the error happen?

```java
@Transactional
public Order find(Long id) { return repo.findById(id).orElseThrow(); }   // context closes on return

// controller
order.getItems().size();   // LazyInitializationException
```

## 2. What is the right fix?

**Load enough data inside the transaction**, per use case:

- **`JOIN FETCH`** or **`@EntityGraph`** for queries that need the relation.
- **DTO projections**: query straight into DTOs.
- **Map to DTOs in the service**, inside the transaction.
- **`@BatchSize`/`default_batch_fetch_size`** when walking collections of many parents.

## 3. Which fixes are wrong?

- **Switching to EAGER**: N+1 everywhere.
- **`hibernate.enable_lazy_load_no_trans=true`**: each lazy load opens a new session and connection, outside any transaction.
- **`Hibernate.initialize`** sprinkled around the code.

## 4. Why is OSIV harmful?

- **Hidden N+1**: lazy queries run in the serializer, outside the service, unseen.
- **Pool exhaustion**: a connection can be held for the whole request, even during external API calls or slow rendering; HikariCP defaults to just 10 connections.
- **Inconsistency**: lazy loads outside a transaction run in autocommit and may see different data than earlier reads.

## Follow-up questions

- **Turning OSIV off in a legacy project?** Enable query logging or query-count tests, fix each failing endpoint, then switch it off.
- **Where is the transaction boundary?** At the service layer; what leaves the service must be a complete DTO.
- **Is `enable_lazy_load_no_trans` ever OK?** Almost never; it's an anti-pattern.
- **Trap:** "Turning on OSIV fixes LazyInitializationException." It just turns the problem into a performance one.
