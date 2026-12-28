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

Returning entities straight from an API can leak data, cause N+1 and send Jackson into a loop. Return a DTO (a `record`), or query straight into one with a projection.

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

## 1. Returning an entity leaks `passwordHash` in the JSON

Open the browser's Network tab, look at the response of `GET /users/7`, and there is `passwordHash` right next to the email. The controller returned the `User` entity, and Jackson writes every property that has a getter. It has no idea which ones are secret.

Relations add two more problems. `Order` has `items` and each item points back to its `order`, so Jackson goes round until it blows up. And every LAZY relation it touches means another SELECT, or a `LazyInitializationException` if the session is closed.

## 2. Query straight into a DTO for list pages

The page shows the order id, the customer name and the total. Declare a `record` with those three and let JPQL fill it:

```java
public record OrderSummary(Long id, String customerName, BigDecimal total) {}

@Query("""
  select new com.shop.OrderSummary(o.id, c.name, o.total)
  from Order o join o.customer c where o.status = :status""")
List<OrderSummary> findSummaries(Status status);   // 1 SQL statement, 3 columns
```

No unused columns are fetched, and Hibernate has no entities to keep watching for changes.

## 3. For writes, load the entity and map to a DTO

Changing an order's status calls for the entity, since dirty checking only saves objects that are managed. Load the order, change the field, then map it to a DTO inside the service before returning. You pay for this with a few extra classes and some mapping code. In exchange, renaming a field in the entity doesn't break the client's app.

## Follow-up questions

- **Where do you map entities to DTOs?** In the service, while the transaction is open. With many fields, MapStruct saves the typing.
- **Do requests need their own DTO?** Yes, so a client cannot send forbidden fields such as `role`.
- **Trap:** `@JsonIgnore` on `passwordHash` hides that one field. The next sensitive field someone adds without the annotation leaks again.
