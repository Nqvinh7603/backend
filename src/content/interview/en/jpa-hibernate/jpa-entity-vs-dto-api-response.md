---
title: "Why shouldn't you return JPA entities directly from an API? How do you use DTOs and projections?"
level: junior
access: free
order: 110
tags: [dto, projection, jackson]
posts: [jpa-anh-xa-e-learning-va-json, jpa-persistence-context-va-n-plus-1]
related: [jpa-lazyinitializationexception-osiv, jpa-fetch-type-lazy-vs-eager, jpa-n-plus-one-problem]
---

## Short answer

An entity is a storage model; a response is an API contract, and coupling them causes many bugs: leaked sensitive fields (`passwordHash`), schema changes breaking the API, Jackson touching LAZY relationships and triggering N+1 or `LazyInitializationException`, and bidirectional links causing infinite recursion. Map to DTOs (Java `record`s), or query straight into DTOs with projections so you SELECT only the needed columns.

## Deep dive

Typical failures when serialising entities:

- Infinite recursion / `StackOverflowError`: `Order.items` → `OrderItem.order` → `Order`… You can patch it with `@JsonManagedReference`/`@JsonBackReference` or `@JsonIgnore`, but that treats the symptom.
- `No serializer found for class ...ByteBuddyInterceptor`: Jackson hits an unloaded LAZY proxy and tries to serialise its internal `hibernateLazyInitializer` field.
- Every LAZY getter Jackson calls is a SELECT (with OSIV on) or an exception (with it off).

Projections in Spring Data JPA:

```java
public record OrderSummary(Long id, String customerName, BigDecimal total) {}

@Query("""
  select new com.shop.OrderSummary(o.id, c.name, o.total)
  from Order o join o.customer c where o.status = :status""")
List<OrderSummary> findSummaries(Status status);
```

Besides constructor expressions there are interface projections (`interface OrderView { Long getId(); }`). Projections don't put entities in the persistence context: no snapshots, no dirty checking, fewer columns, less memory. Use entities when you'll modify and save; use projections for read screens and lists.

## Tips & follow-ups

- Senior angle: interface projections with nested properties (open projections, `@Value` SpEL) may load the full entity and lose the benefit; prefer records + JPQL.
- Follow-up: where do you map entities to DTOs? In the service, inside the transaction; MapStruct removes the boilerplate.
- **Common misconception:** adding `@JsonIgnore` is enough. You're still turning your database structure into an API contract.
