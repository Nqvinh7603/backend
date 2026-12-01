---
title: "A user changes /orders/123 to /orders/124 and sees someone else's order: what's the bug and the fix?"
level: mid
access: pro
order: 520
subtopic: authorization
tags: [idor, authorization, owasp]
posts: [tan-cong-web-va-owasp-top-10, phan-quyen-rbac-sso-va-oauth2]
related: [rbac-abac-permission-checks, authentication-vs-authorization-401-403, owasp-top-10-spring-boot]
quiz:
  question: "`GET /orders/{id}` requires login and then calls `findById(id)`. User A changes the id to user B's order and sees it. What is the correct fix?"
  options:
    - "Switch ids to UUIDs so they cannot be guessed"
    - "Hide links to other users' orders in the UI"
    - "Bind the query to the owner: `findByIdAndOwnerId(id, userId)`"
    - "Add a `USER` role check with `@PreAuthorize`"
  answer: 2
  why: "IDOR is a missing object-level check: the endpoint checks you may call the API but not that the record is yours. UUIDs or hidden UI only make guessing harder and do not replace the check; a role check is still only function-level."
---

## Short answer

That is **IDOR** (or **BOLA**), part of **Broken Access Control**, #1 in the OWASP Top 10: the endpoint checks "may you call this API" but **forgets "is this record yours"**. Fix it by **scoping the query to the identity in the token**.

```mermaid
flowchart TD
  R["GET /orders/124"] --> F{"Has orders:read?"}
  F -->|"no"| D["403 Forbidden"]
  F -->|"yes"| O{"Order owned by<br/>token's user?"}
  O -->|"no"| N["404 Not Found"]
  O -->|"yes"| OK["Return the order"]
```

**3 points to say:**

1. **Function-level** (may call the endpoint) differs from **object-level** (may touch this record); IDOR is the missing second layer.
2. Put **owner/tenant right in the `WHERE`** (`findByIdAndOwnerId`), never trust the client's ID; return **404** so the record's existence doesn't leak.
3. **UUIDs or hidden UI buttons don't replace authorization checks**; test two users A/B on every endpoint in CI.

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

## Follow-up questions

- **Finding IDOR systematically?** Integration tests with two users A/B: A requesting B's resource must get 404; run it in CI for every endpoint.
- **Function-level vs object-level?** Function-level: may you call the endpoint; object-level: may you touch this record.
- **Spotting id enumeration?** Log and alert when one user gets many consecutive 404/403s on sequential ids.
- **Trap:** "Hiding the button in the UI is enough." Attackers call the API directly.
