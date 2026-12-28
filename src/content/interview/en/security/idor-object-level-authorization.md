---
title: "A user changes /orders/123 to /orders/124 and sees someone else's order: what's the bug and the fix?"
level: mid
access: pro
order: 530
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
  wrong:
    - "A UUID is only hard to guess. Once an id leaks through a link, a log or another API, the order still opens."
    - "No link is needed: typing the URL or calling the API with curl reaches the endpoint."
    - "A and B both have role `USER`, so the check always passes. It says nothing about whose order it is."
---

## Short answer

This is IDOR: the endpoint checks that the user may call the API but never checks that the order belongs to them. Fix it by adding the owner to the query, using the user ID from the token.

```mermaid
flowchart TD
  R["GET /orders/124"] --> F{"Has orders:read?"}
  F -->|"no"| D["403 Forbidden"]
  F -->|"yes"| O{"Order owned by<br/>token's user?"}
  O -->|"no"| N["404 Not Found"]
  O -->|"yes"| OK["Return the order"]
```

**3 points to say:**

1. Check permission per record as well as per endpoint.
2. Never trust IDs sent by the client.
3. UUIDs don't replace permission checks.

## 1. `findById(124)` returns the order to any logged-in user

User A sends `GET /orders/124` with their own valid token. Spring Security lets it through because A is logged in, then `findById(124)` loads order 124, which is B's. No line asks whose order it is.

```java
orderRepo.findById(id);                                   // bug: anyone changing id can read it
orderRepo.findByIdAndOwnerId(id, currentUser.id())        // right: filtered by owner
    .orElseThrow(NotFoundException::new);                 // 404, doesn't reveal the record
```

With the second version B's order doesn't match the condition, so A gets a 404. `currentUser.id()` must come from the authenticated token; if it came from the query string or body, A would simply send B's ID.

## 2. Endpoints that often miss the owner check

The detail endpoint is usually checked first. In a review, also look at:

- Update and delete endpoints: `PUT /orders/{id}`, `DELETE /files/{id}`.
- IDs inside the body: `{"accountId": 5}`.
- Multi-tenant queries missing a `tenant_id` condition.

## 3. Switching to UUIDs leaves the IDOR in place

With UUIDs, walking through 123, 124, 125 stops working. The ID can still leak through a shared link, a log or an email, and whoever has it can open the order. UUIDs are fine to use as long as the query still filters by owner.

## Follow-up questions

- **How do you test it?** Create users A and B, have A call every endpoint with B's IDs, and expect 404 or 403.
- **Why 404 rather than 403?** A 403 tells the caller that the record exists.
- **Trap:** Adding `hasRole('USER')` and calling it fixed. A and B share that role, so A still reads B's order.
