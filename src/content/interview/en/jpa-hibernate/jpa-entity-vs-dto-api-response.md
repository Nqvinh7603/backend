---
title: "Why shouldn't you return JPA entities directly from an API? How do you use DTOs and projections?"
level: junior
access: free
order: 420
subtopic: spring-data-queries
tags: [dto, projection, jackson]
posts: [jpa-anh-xa-e-learning-va-json, jpa-persistence-context-va-n-plus-1, dto-response-va-validation-rest-spring, thiet-ke-rest-api-spring-boot, pet-project-api-va-trien-khai]
related: [jpa-lazyinitializationexception-osiv, jpa-fetch-type-lazy-vs-eager, jpa-n-plus-one-problem, put-vs-patch-rest-api]
quiz:
  question: "A controller returns the `User` entity directly; it has a `passwordHash` field and a bidirectional link to `orders`. What can happen?"
  options:
    - "`passwordHash` leaks, and Jackson loops forever on the bidirectional link"
    - "Nothing: Jackson skips an entity's sensitive fields by itself"
    - "Jackson serializes only the `@Id` field and skips the rest"
    - "Spring converts the entity to a DTO before returning it"
  answer: 0
  why: "Jackson serializes every getter, including sensitive fields and bidirectional links (infinite loop, N+1). Nothing filters automatically; map to a DTO `record` so the response is its own contract."
---

## Short answer

An **entity** is the storage model, a **response** is the API contract: tying them together leaks data, causes N+1 and infinite loops, and breaks the API when the schema changes. Map to a **DTO** (`record`), or query straight into a DTO with a **projection**.

```mermaid
flowchart TD
  Q{"Use case?"} -->|"read, list"| P["projection record<br/>select needed columns"]
  Q -->|"write"| E["load entity, change field"]
  E --> C["dirty checking saves"]
  C --> M["service maps to DTO"]
  P --> R["return DTO to API"]
  M --> R
```

**3 points to say:**

1. Returning entities **leaks sensitive fields** (`passwordHash`), causes **N+1** or `LazyInitializationException`, and **infinite loops** on bidirectional relations.
2. **Reads**: a `record` projection + JPQL, no persistence context, no snapshot; **writes**: load the entity, change it, let dirty checking save.
3. `@JsonIgnore` is **not enough**: you still turn the DB structure into the API contract.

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
