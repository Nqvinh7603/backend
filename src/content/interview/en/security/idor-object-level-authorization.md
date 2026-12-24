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

That's **IDOR**: the endpoint checks "may you call this API" but **forgets to check "is this record yours"**. Fix it by **filtering by the user in the token** right in the query.

```mermaid
flowchart TD
  R["GET /orders/124"] --> F{"Has orders:read?"}
  F -->|"no"| D["403 Forbidden"]
  F -->|"yes"| O{"Order owned by<br/>token's user?"}
  O -->|"no"| N["404 Not Found"]
  O -->|"yes"| OK["Return the order"]
```

**3 points to say:**

1. Check permission per record, not just per endpoint.
2. Never trust IDs sent by the client.
3. UUIDs don't replace permission checks.

## 1. How do you fix it?

Like numbered lockers: knowing someone else's locker number doesn't let you open it; the guard must check your key matches your own locker.

```java
orderRepo.findById(id);                                   // bug: anyone changing id can read it
orderRepo.findByIdAndOwnerId(id, currentUser.id())        // right: filtered by owner
    .orElseThrow(NotFoundException::new);                 // 404, doesn't reveal the record
```

## 2. Where does IDOR hide?

- Update and delete endpoints: `PUT /orders/{id}`, `DELETE /files/{id}`.
- Parameters in the body: `{"accountId": 5}`.
- Multi-tenant systems missing a `tenant_id` condition.

## 3. Does switching to UUIDs fix it?

No. UUIDs only make guessing harder; an ID leaked via a link, log or email is still readable. Check permissions for real on the server.

## Follow-up questions

- **How do you test it?** Create users A and B; A calls every endpoint with B's IDs, expecting 404 or 403.
- **Why 404 rather than 403?** So you don't confirm the record exists.
- **Trap:** "We check the USER role, so it's safe." That's function-level; IDOR is missing the per-record check.
