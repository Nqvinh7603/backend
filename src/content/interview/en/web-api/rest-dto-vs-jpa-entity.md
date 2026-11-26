---
title: "Why shouldn't a controller return JPA entities directly?"
level: junior
access: free
order: 70
tags: [dto, jpa, spring, layering]
posts: [dto-response-va-validation-rest-spring, thiet-ke-rest-api-spring-boot, pet-project-api-va-trien-khai]
related: [put-vs-patch-rest-api, bean-validation-request-dto, rest-api-versioning-breaking-changes]
---

## Short answer

An entity is the persistence model, a response is the API contract; tying them together breaks the API on every schema change, leaks sensitive fields such as `passwordHash`, and causes lazy-loading errors or JSON cycles. Use DTOs (usually Java `record`s) at the controller boundary and map in the service. The controller handles HTTP, the service owns business logic and transactions, the repository handles data access.

## Deep dive

### Concrete problems
- **Data leaks**: Jackson serialises every getter — `passwordHash`, `deletedAt`, internal fields. In the other direction, accepting an entity as a request body invites mass assignment (client sends `"role":"ADMIN"`).
- **Lazy loading**: serialising a `LAZY` relation outside a transaction throws `LazyInitializationException`, or with Open Session In View it triggers hidden N+1 queries.
- **Cycles**: bidirectional `Order ↔ Customer` serialises forever.
- **Tight coupling**: renaming a column or splitting a table breaks clients; schema and API cannot evolve independently.

### The standard pattern
```java
public record UserResponse(Long id, String email, String displayName) {
    static UserResponse from(User u) {
        return new UserResponse(u.getId(), u.getEmail(), u.getDisplayName());
    }
}

@GetMapping("/users/{id}")
UserResponse get(@PathVariable Long id) {
    return userService.getById(id); // service returns a DTO, mapped inside the transaction
}
```
Map inside the service (within the transaction) so lazy relations are safe; for large lists use projections/`select new` to fetch only needed columns. MapStruct helps when there are many DTOs.

### Layer responsibilities
| Layer | Does | Should not |
|---|---|---|
| Controller | Parse request, validate, status codes | Business logic, `@Transactional` |
| Service | Business logic, transactions, DTO mapping | Know about `HttpServletRequest` |
| Repository | Queries | Business logic |

## Tips & follow-ups

- Mention separate request and response DTOs: create, update and response shapes usually differ.
- Follow-up: isn't it verbose? Yes, but `record` + MapStruct cut most of it, and you get a stable API in return.
- Senior point: disable `spring.jpa.open-in-view` to surface lazy-loading bugs early instead of silent N+1 in production.
- **Common misconception:** `@JsonIgnore` on the entity is enough. It treats the symptom, but the API stays coupled to the schema and endpoints cannot have their own shapes.
