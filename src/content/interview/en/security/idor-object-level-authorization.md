---
title: "A user changes /orders/123 to /orders/124 and sees someone else's order: what's the bug and the fix?"
level: mid
access: pro
order: 100
tags: [idor, authorization, owasp]
posts: [tan-cong-web-va-owasp-top-10, phan-quyen-rbac-sso-va-oauth2]
related: [rbac-abac-permission-checks, authentication-vs-authorization-401-403, owasp-top-10-spring-boot]
---

## Short answer

That's IDOR (Insecure Direct Object Reference), called BOLA in the OWASP API Top 10 — part of Broken Access Control, #1 in the OWASP Top 10 in both 2021 and 2025. The endpoint checks "may you call this API" (`hasAuthority('orders:read')`) but not "does this record belong to you". The fix is to always constrain the query by the caller's identity taken from the token, never trusting IDs from the client.

## Deep dive

### The fix

```java
@GetMapping("/orders/{id}")
@PreAuthorize("hasAuthority('orders:read')")
public OrderDto get(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
    Long userId = Long.valueOf(jwt.getSubject());
    return orderRepo.findByIdAndOwnerId(id, userId)       // constrained in the query
        .map(OrderDto::from)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
}
```

- Put the owner/tenant condition in the `WHERE` clause rather than loading and comparing in Java (easy to forget on another endpoint).
- Return 404 instead of 403 so you don't reveal that the record exists.
- For complex rules (branch admins, shared access), centralize in a policy bean: `@PreAuthorize("@orderPolicy.canRead(authentication, #id)")`.
- Multi-tenant: Hibernate `@TenantId`/filters or PostgreSQL Row-Level Security as a safety net at a lower layer.

### Where IDOR likes to hide

- Sub-resources: `/orders/{id}/invoice`, `/attachments/{fileId}`.
- PUT/PATCH bodies containing `ownerId` or `userId` — mass assignment lets users change ownership. Use dedicated DTOs; never bind entities directly.
- Nested GraphQL resolvers, CSV exports, async jobs that accept IDs.

### Do UUIDs solve it?

Random UUIDs make IDs hard to guess, but IDs still leak via URLs, logs and shared emails. That's mitigation, not a substitute for authorization.

## Tips & follow-ups

- Follow-up: "How do you catch IDOR systematically?" → integration tests with two users A/B: A requesting B's resource must get 404; run it in CI for every endpoint.
- Strong point: clearly separate function-level from object-level authorization.
- Mention logging and alerting when a user gets many consecutive 404/403s on sequential IDs — a sign of enumeration.
- **Common misconception:** "Hiding the button in the UI is enough" — attackers call the API directly.
