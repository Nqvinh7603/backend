---
title: "A user changes /orders/123 to /orders/124 and sees someone else's order: what's the bug and the fix?"
level: mid
access: pro
order: 420
subtopic: authorization
tags: [idor, authorization, owasp]
posts: [tan-cong-web-va-owasp-top-10, phan-quyen-rbac-sso-va-oauth2]
related: [rbac-abac-permission-checks, authentication-vs-authorization-401-403, owasp-top-10-spring-boot]
---

## Short answer

That's **IDOR** (Insecure Direct Object Reference), or **BOLA** in the OWASP API Top 10, part of **Broken Access Control**, ranked number 1 in both the 2021 and 2025 OWASP Top 10. The endpoint checks "may you call this API" (`hasAuthority('orders:read')`) but **not "does this record belong to you"**. Fix it by always **scoping queries to the identity from the token**, never trusting ids from the client.

## 1. How do you fix it?

```java
@GetMapping("/orders/{id}")
@PreAuthorize("hasAuthority('orders:read')")
public OrderDto get(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
    Long userId = Long.valueOf(jwt.getSubject());
    return orderRepo.findByIdAndOwnerId(id, userId)        // owner in the WHERE clause
        .map(OrderDto::from)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
}
```

- **Put the owner/tenant condition in the `WHERE`**, rather than loading and comparing in Java (easy to forget elsewhere).
- **Return 404** instead of 403 so existence isn't revealed.
- **Complex rules** (branch admins, shared access): centralize in a policy bean, `@PreAuthorize("@orderPolicy.canRead(authentication, #id)")`.
- **Multi-tenant**: Hibernate `@TenantId`/filters or PostgreSQL Row-Level Security as a safety net underneath.

## 2. Where does IDOR hide?

- **Sub-resources**: `/orders/{id}/invoice`, `/attachments/{fileId}`.
- **PUT/PATCH bodies** containing `ownerId`/`userId`: **mass assignment** lets users change ownership. Use dedicated DTOs; never bind entities directly.
- **Nested GraphQL resolvers**, CSV exports, async jobs that take ids.

## 3. Does switching to UUIDs fix it?

Random UUIDs make ids **hard to guess**, but they still leak through URLs, logs and shared emails. It's mitigation, **not a substitute for authorization**.

## Summary

- IDOR/BOLA: missing record-level authorization.
- Scope by owner/tenant inside the query itself.
- Return 404 for resources that aren't yours.
- UUIDs don't replace authorization checks.

## Follow-up questions

- **Finding IDOR systematically?** Integration tests with two users A/B: A requesting B's resource must get 404; run it in CI for every endpoint.
- **Function-level vs object-level?** Function-level: may you call the endpoint; object-level: may you touch this record.
- **Spotting id enumeration?** Log and alert when one user gets many consecutive 404/403s on sequential ids.
- **Trap:** "Hiding the button in the UI is enough." Attackers call the API directly.
