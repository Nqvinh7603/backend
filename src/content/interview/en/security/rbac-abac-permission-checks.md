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

RBAC grants permissions to roles and roles to users. Code should check the permission (`orders:refund`) rather than the role name (`ADMIN`), so that changing who may do what is only a data change.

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

## 1. Adding a `SUPPORT` role without touching code

The support team needs to issue refunds. If the code says `hasRole('ADMIN')`, you have to find every such line, edit it and redeploy. If the code checks a permission, you add one row to `role_permissions` linking `SUPPORT` to `orders:refund`.

```java
// users → roles → permissions, collected into GrantedAuthority at login
@PreAuthorize("hasAuthority('orders:refund')")
public void refund(long orderId) { ... }
```

## 2. RBAC can't tell which branch an order belongs to

The managers of branch A and branch B have the same role and the same `orders:refund` permission. A rule such as "only approve orders from your own branch" depends on the `branch_id` of both the user and the order, which RBAC has no way to express.

That part needs ABAC, where the decision is based on attributes. The simplest version puts the `branch_id` condition in the query that loads the order, so an order from another branch is simply not found.

## 3. Permissions in the JWT or looked up per request

With permissions in the JWT the API makes no DB call, but someone who just lost a permission can keep using the old token until it expires. A lookup per request revokes sooner. The price is a 1–5 minute cache to spare the DB, and old permissions stay valid for as long as that cache entry.

For sensitive actions such as refunds, look them up. The JWT suits permissions that rarely change, combined with short-lived tokens.

## Follow-up questions

- **`hasRole` vs `hasAuthority`?** `hasRole('ADMIN')` adds a prefix and checks `ROLE_ADMIN`; `hasAuthority` compares the exact string you wrote.
- **Check in the controller or the service?** In the service, so every call path is checked.
- **Trap:** If you check `orders:refund` but forget the branch, the manager of branch A can still refund orders from branch B.
