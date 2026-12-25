---
title: "What is RBAC, what are its limits, and why check permissions rather than roles?"
level: mid
access: pro
order: 520
subtopic: authorization
tier: extended
tags: [rbac, abac, authorization, spring-security]
posts: [phan-quyen-rbac-sso-va-oauth2, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [authentication-vs-authorization-401-403, idor-object-level-authorization, resource-server-jwt-validation-checklist]
quiz:
  question: "Code checks `hasRole('ADMIN')` everywhere. The company wants a new `SUPPORT` role that may issue refunds. What design is better?"
  options:
    - "Add `SUPPORT` to every place that checks `ADMIN`"
    - "Check the `orders:refund` permission and map permissions to roles in data"
    - "Let `SUPPORT` staff share the admin account"
    - "Merge `SUPPORT` into `ADMIN` to avoid code changes"
  answer: 1
  why: "With permission checks, adding a role is just a data change in `roles → permissions`, with no redeploy. Role checks in code force edits everywhere each time the policy changes."
  wrong:
    - "That gives `SUPPORT` every admin action, not just refunds, and each new role means editing code again."
    - "With a shared account, support gets full admin rights and the audit log can no longer tell who did what."
    - "Support only needs refunds but would hold full admin rights, which breaks least privilege."
---

## Short answer

**RBAC** grants permissions to roles and roles to users. Code should **check permissions** (`orders:refund`), **not roles** (`ADMIN`), so changing access is just changing data.

```mermaid
flowchart TD
  U["User"] --> R["Role: STORE_MANAGER"]
  R --> P["Permission: orders:refund"]
  P --> C["hasAuthority orders:refund"]
  C --> A{"Order in same branch?<br/>ABAC, ownership"}
```

**3 points to say:**

1. Use `hasAuthority`, don't scatter `hasRole`.
2. Context-based conditions need ABAC.
3. Permissions in a JWT revoke slowly.

## 1. The data model and the check?

Like a staff badge: it says "may issue refunds" (permission), not "is a manager" (role). A new position just needs a badge with the right rights.

```java
// users → roles → permissions, collected into GrantedAuthority at login
@PreAuthorize("hasAuthority('orders:refund')")
public void refund(long orderId) { ... }
```

Adding a `SUPPORT` role that may refund: just add a row to `role_permissions`, no code change.

## 2. What if RBAC isn't enough?

"Only approve orders from your own branch" depends on user and record attributes: use **ABAC** (attribute-based) or check ownership right in the query.

## 3. Permissions in the JWT or looked up per request?

| Approach | Pro | Con |
|---|---|---|
| In the JWT | no DB call | revocation waits for expiry |
| Per request | changes apply at once | needs a 1–5 minute cache |

## Follow-up questions

- **`hasRole` vs `hasAuthority`?** `hasRole('ADMIN')` adds a prefix and checks `ROLE_ADMIN`.
- **Check in the controller or the service?** The service, so every call path is checked.
- **Trap:** "Checking roles in code is flexible enough." Every policy change means editing code and redeploying.
