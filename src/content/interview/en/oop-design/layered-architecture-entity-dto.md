---
title: "What is layered architecture? Package by layer or by feature?"
level: junior
access: pro
order: 710
subtopic: architecture
tags: [architecture, layered, dto]
posts: [kien-truc-layered-hexagonal-clean, ddd-va-cau-truc-package]
related: [hexagonal-ports-and-adapters, domain-model-vs-jpa-entity, architecture-rules-enforcement]
quiz:
  question: "A controller returns the JPA entity `User` (with `passwordHash` and lazy relations) straight as JSON. How should you fix it?"
  options:
    - "Return a dedicated response DTO, mapped explicitly from the entity"
    - "Enable open-in-view so lazy loading works during serialization"
    - "Let the controller call the repository directly to drop a layer"
    - "Make every relation `EAGER` so the JSON always has full data"
  answer: 0
  why: "At the controller boundary, data in and out is a DTO, not a JPA entity, so sensitive fields and lazy loading do not leak. Open-in-view only hides the problem and holds a DB connection for the whole request, so turn it off."
  wrong:
    - "Open-in-view only hides the lazy error and holds a DB connection for the whole request; `passwordHash` still leaks into the JSON."
    - "Dropping a layer does not change what is returned: the JSON is still the entity with `passwordHash` and lazy relations."
    - "`EAGER` loads extra data on every query and invites N+1, while `passwordHash` still leaks."
---

## Short answer

The controller takes the request, the service runs the business logic, the repository reads and writes the DB; each layer calls only the one right below. Data in and out of the controller is a DTO, never a JPA entity.

```mermaid
flowchart TD
  R["HTTP request"] -->|"Request DTO"| C["Controller"]
  C --> S["Service: business logic"]
  S --> P["Repository"]
  P --> DB["Database"]
  C -->|"Response DTO"| O["HTTP response"]
```

**3 points to say:**

1. Controllers don't call repositories directly.
2. APIs return DTOs, not entities.
3. Prefer packages by feature.

## 1. Return DTOs instead of JPA entities from controllers

`GET /users/42` returns the `User` entity as is, and the hashed password travels all the way to the browser. Lazy relations add trouble of their own: while converting to JSON, each relation touched runs another query, or throws `LazyInitializationException` if the session is closed. Later you change a DB column, update the entity to match, and the client breaks.

Return a DTO with only what the client needs:

```java
public record UserResponse(String id, String name) {
    static UserResponse from(User u) { return new UserResponse(u.id(), u.name()); }
}
```

Also set `spring.jpa.open-in-view=false`. Spring Boot turns it on by default, which keeps the session open for the whole request, so lazy-loading mistakes stay hidden and the DB connection is held for longer.

## 2. Package by feature instead of by layer

With packages by layer (`controller/`, `service/`, `repository/`), the code of a single feature is spread over all three. Classes have to be `public` for the other packages to call them, so nothing stays hidden.

Go by feature instead: `order/` holds all three classes for orders, and `payment/` does the same. Internal classes can be package-private, and splitting `payment/` into its own module later is easy. Inside each package the order is still controller, service, repository. For an app with a handful of entities, packages by layer do the job.

## Follow-up questions

- **Weakness of pure layering?** Business logic depends on the storage layer; that's why hexagonal exists.
- **Are pass-through layers a problem?** A few are fine; if there are many, merge some.
- **Trap:** Dropping the DTO because its fields match the entity ties the API to the DB table. A DTO is the contract with the client and changes at its own pace.
