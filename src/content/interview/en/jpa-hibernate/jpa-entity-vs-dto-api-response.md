---
title: "Why shouldn't you return JPA entities directly from an API? How do you use DTOs and projections?"
level: junior
access: pro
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
  wrong:
    - "Jackson does not know which fields are sensitive; it serializes every getter unless you add `@JsonIgnore` yourself."
    - "Jackson ignores JPA annotations: every property with a getter is written out, not just `@Id`."
    - "Spring returns exactly the object you return; mapping to a DTO is your code's job."
---

## Short answer

An **entity** is how data is stored, a **response** is a promise to the client; gluing them together causes **data leaks, N+1 and infinite loops**. Return a **DTO** (`record`), or query straight into a DTO with a **projection**.

```mermaid
flowchart TD
  Q{"Which job?"} -->|"read, list"| P["projection record<br/>only needed columns"]
  Q -->|"write"| E["load entity, change fields"]
  E --> M["service maps to DTO"]
  P --> R["return DTO from the API"]
  M --> R
```

**3 points to say:**

1. Returning entities easily leaks fields like `passwordHash`.
2. Projections for reads, entities for writes.
3. `@JsonIgnore` is a patch; it does not separate the contract.

## 1. What goes wrong when you return entities?

Like handing a customer the whole stock ledger instead of a receipt: they see things they should not.

- Sensitive fields such as `passwordHash` leak.
- Two-way relations (`Order` → `items` → `order`) loop forever in Jackson.
- Every LAZY relation Jackson touches means one more SELECT or an exception.

## 2. How do you write a projection?

```java
public record OrderSummary(Long id, String customerName, BigDecimal total) {}

@Query("""
  select new com.shop.OrderSummary(o.id, c.name, o.total)
  from Order o join o.customer c where o.status = :status""")
List<OrderSummary> findSummaries(Status status);   // 1 SQL statement, 3 columns
```

## 3. When do you use an entity, when a projection?

| | Entity | Projection DTO |
|---|---|---|
| Used for | changing and saving | read screens, lists |
| Change tracking | yes | no |
| Columns fetched | all of them | only the needed ones |

## Follow-up questions

- **Where do you map entities to DTOs?** In the service, inside the transaction; MapStruct removes the hand-written code.
- **Do requests need their own DTO?** Yes, so a client cannot send forbidden fields such as `role`.
- **Trap:** "Adding `@JsonIgnore` is enough." Your database structure still becomes the API contract.
