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

An **entity** is the storage model and a **response** is the API contract; merging them means the API **breaks on every schema change**, **sensitive fields leak** easily (`passwordHash`), and you get lazy-loading errors or JSON loops. Use **DTOs** (usually Java `record`s) at the controller boundary, mapped in the service. Controllers handle HTTP, services handle business logic and transactions, repositories handle data access.

## 1. What goes wrong when returning entities?

- **Data leaks**: Jackson serializes every getter: `passwordHash`, `deletedAt`, internal fields.
- **Mass assignment**: accepting an entity as the request body lets clients send `"role":"ADMIN"`.
- **Lazy loading**: `LAZY` relations outside a transaction throw `LazyInitializationException`; with Open Session In View they become hidden N+1.
- **Loops**: bidirectional `Order ↔ Customer` serializes forever.
- **Tight coupling**: renaming a column or splitting a table breaks clients.

## 2. What's the standard pattern?

```java
public record UserResponse(Long id, String email, String displayName) {
    static UserResponse from(User u) {
        return new UserResponse(u.getId(), u.getEmail(), u.getDisplayName());
    }
}

@GetMapping("/users/{id}")
UserResponse get(@PathVariable Long id) {
    return userService.getById(id);   // the service returns a DTO, mapped inside the transaction
}
```

Map **in the service** (inside the transaction) so lazy relations are safe to access; for large lists use projections/`select new` to fetch only needed columns. MapStruct helps with many DTOs.

## 3. What does each layer do?

| Layer | Job | Shouldn't |
|---|---|---|
| Controller | Parse request, validate, status codes | Business logic, `@Transactional` |
| Service | Business logic, transactions, DTO mapping | Know about `HttpServletRequest` |
| Repository | Queries | Business logic |

## Summary

- Entity is storage, DTO is the API contract.
- Returning entities: leaks, lazy loading, loops, coupling.
- Separate request and response DTOs.
- Map in the service, inside the transaction.

## Follow-up questions

- **Don't DTOs add boilerplate?** Yes, but `record`s + MapStruct cut it a lot, in exchange for a stable API.
- **One DTO for request and response?** Avoid it: create, update and response usually differ.
- **Catching lazy-loading bugs early?** Turn off `spring.jpa.open-in-view` so errors surface immediately instead of as hidden N+1 in production.
- **Trap:** "`@JsonIgnore` on the entity is enough." It treats the symptom; the API stays coupled to the schema and endpoints can't have their own shapes.
