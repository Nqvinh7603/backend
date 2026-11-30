---
title: "When does LazyInitializationException occur? What is open-session-in-view and why turn it off?"
level: mid
access: free
order: 530
subtopic: queries-performance
tags: [lazy-loading, osiv, spring-boot]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa-phan-2, loi-thuong-gap-spring-boot-va-cach-debug]
related: [jpa-fetch-type-lazy-vs-eager, jpa-n-plus-one-problem, jpa-entity-vs-dto-api-response]
---

## Short answer

**`LazyInitializationException`** happens when code touches an unloaded LAZY relation **after the persistence context has closed**, usually in a controller or while Jackson serializes. **Open-session-in-view** (OSIV) keeps the `EntityManager` open for the whole request so the error "goes away", at the cost of **hidden N+1** and **connections held longer**. Spring Boot enables OSIV by default (with a warning log); turn it off with `spring.jpa.open-in-view=false`.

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

## Summary

- The error comes from touching LAZY data after the context closes.
- Fix: fetch enough inside the transaction (JOIN FETCH, EntityGraph, DTOs).
- OSIV hides the error behind N+1 and held connections.
- Turn OSIV off: `spring.jpa.open-in-view=false`.

## Follow-up questions

- **Turning OSIV off in a legacy project?** Enable query logging or query-count tests, fix each failing endpoint, then switch it off.
- **Where is the transaction boundary?** At the service layer; what leaves the service must be a complete DTO.
- **Is `enable_lazy_load_no_trans` ever OK?** Almost never; it's an anti-pattern.
- **Trap:** "Turning on OSIV fixes LazyInitializationException." It just turns the problem into a performance one.
