---
title: "Why shouldn't you return JPA entities directly from an API? How do you use DTOs and projections?"
level: junior
access: free
order: 420
subtopic: queries-performance
tags: [dto, projection, jackson]
posts: [jpa-anh-xa-e-learning-va-json, jpa-persistence-context-va-n-plus-1, dto-response-va-validation-rest-spring, thiet-ke-rest-api-spring-boot, pet-project-api-va-trien-khai]
related: [jpa-lazyinitializationexception-osiv, jpa-fetch-type-lazy-vs-eager, jpa-n-plus-one-problem, put-vs-patch-rest-api]
---

## Short answer

An **entity** is the storage model and a **response** is the API contract; tying them together causes many bugs: sensitive fields leak (`passwordHash`), schema changes break the API, Jackson touching LAZY relations triggers N+1 or `LazyInitializationException`, and bidirectional relations loop forever. Map to a **DTO** (a Java `record`), or query straight into a DTO with a **projection** so you only SELECT the columns you need.

## 1. What goes wrong when serializing entities?

- **Infinite loop / `StackOverflowError`**: `Order.items` → `OrderItem.order` → `Order`… `@JsonManagedReference`/`@JsonBackReference` or `@JsonIgnore` only patch the symptom.
- **`No serializer found for class ...ByteBuddyInterceptor`**: Jackson meets an unloaded LAZY proxy and tries to serialize its internal `hibernateLazyInitializer` field.
- **Every LAZY getter** Jackson calls is a SELECT (OSIV on) or an exception (OSIV off).

## 2. How do you write a projection?

```java
public record OrderSummary(Long id, String customerName, BigDecimal total) {}

@Query("""
  select new com.shop.OrderSummary(o.id, c.name, o.total)
  from Order o join o.customer c where o.status = :status""")
List<OrderSummary> findSummaries(Status status);   // 1 SQL statement, 3 columns
```

Besides constructor expressions there are **interface projections** (`interface OrderView { Long getId(); }`). With a derived query (`List<OrderView> findByStatus(Status s)`), Hibernate selects only the columns that have getters instead of pulling heavy `TEXT`/`BLOB` columns too.

## 3. When an entity, when a projection?

| Criterion | Entity | DTO projection |
|---|---|---|
| Used for | Modify and save | Read screens, lists |
| Persistence context | Yes, with a snapshot | No |
| Dirty checking | Yes | No |
| Columns | All | Only those needed |

## Summary

- Entity is storage, DTO is the API contract: keep them apart.
- Returning entities leaks data, causes N+1 and loops, and breaks the API on schema changes.
- Reads: record projections + JPQL.
- Writes: load the entity, modify it, let dirty checking save.

## Follow-up questions

- **Where do you map entities to DTOs?** In the service, inside the transaction; MapStruct cuts the hand-written code.
- **Any trap with interface projections?** Open projections (`@Value` SpEL) or nested properties can load the whole entity and lose the benefit; prefer records + JPQL.
- **Do requests need DTOs too?** Yes: it prevents mass assignment (a client sending forbidden fields like `role`).
- **Should request and response share one DTO?** No: create, update and response usually differ in fields; keep them separate so each endpoint has its own shape.
- **Trap:** "Adding `@JsonIgnore` is enough." You still turn your DB structure into the API contract.

::::deep[What each layer does around DTOs, and catching lazy loading early]
| Layer | Job | Should not |
|---|---|---|
| Controller | Parse the request, validate, pick the status code | Business logic, `@Transactional` |
| Service | Business logic, transaction, map entity → DTO | Know about `HttpServletRequest` |
| Repository | Queries, projections | Business logic |

Turn off `spring.jpa.open-in-view` (Spring Boot enables it by default and logs a warning at startup): touching a LAZY relation outside a transaction then fails right away in development instead of becoming a hidden N+1 in production. With many DTO types, MapStruct generates the mapping code at compile time, without reflection.
::::
