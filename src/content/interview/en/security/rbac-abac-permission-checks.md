---
title: "What is RBAC, what are its limits, and why check permissions rather than roles?"
level: mid
access: pro
order: 510
subtopic: authorization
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
---

## Short answer

**RBAC** grants permissions to roles and roles to users. Code should **check permissions** (`orders:refund`) **not roles** (`ADMIN`), so changing access is just changing data. Context conditions ("only orders from my branch") are beyond RBAC: you need **ABAC** or ownership checks.

```mermaid
flowchart TD
  U["User"] --> R["Role: STORE_MANAGER"]
  R --> P["Permission: orders:refund"]
  P --> C["hasAuthority orders:refund"]
  C --> A{"Order in same branch?<br/>ABAC, ownership"}
```

**3 points to say:**

1. **`users → roles → permissions`**; at login collect permissions into `GrantedAuthority`, and code only asks **`hasAuthority`**.
2. **`hasRole('ADMIN')` adds the `ROLE_` prefix**; checking roles in code means a new role needs a redeploy.
3. Permissions **in the JWT** cost no I/O but **revoke slowly**; **looking them up per request** is instant but needs a cache (TTL 1–5 minutes).

## 1. The data model and the check?

`users ⟷ user_roles ⟷ roles ⟷ role_permissions ⟷ permissions`. At login, collect the permissions of every role into `GrantedAuthority`s.

```java
@PreAuthorize("hasAuthority('orders:refund')")
public void refund(Long orderId) { ... }
```

## 2. How does `hasRole` differ from `hasAuthority`?

- **`hasRole('ADMIN')`** adds a prefix and actually checks the `ROLE_ADMIN` authority.
- **`hasAuthority('ADMIN')`** checks exactly `ADMIN`.

The classic bug: store the role as `ADMIN`, then use `hasRole` → **always 403**.

## 3. What if RBAC isn't enough?

- **Role explosion**: `MANAGER_HCM`, `MANAGER_HN_READONLY`… when you cram context into roles.
- **ABAC** decides by attributes of the user (department), the resource (owner, status) and the environment (time, IP). In Spring: `@PreAuthorize("@orderPolicy.canEdit(authentication, #id)")` or a custom `AuthorizationManager`.
- **At scale**: a policy engine (OPA, Cedar) or ReBAC (OpenFGA, Google Zanzibar style).

## 4. Permissions in the JWT, or looked up per request?

| Approach | Pros | Cons |
|---|---|---|
| In the JWT | No I/O | Slow revocation until expiry, bloated tokens |
| Per-user lookup per request | Instant updates | Needs caching (Caffeine/Redis, 1–5 min TTL, evict on change) |

In practice: the JWT carries coarse scopes/roles; **fine-grained permissions come from a cache** in the service owning the data. Avoid an uncached DB lookup per (method, path) on every request.

## Follow-up questions

- **Do permission changes affect logged-in users immediately?** It depends where permissions live; state the revocation-delay trade-off.
- **Can RBAC replace ownership checks?** No; keep function-level (permissions) separate from object-level (ownership).
- **What should the default be?** Deny-by-default: `anyRequest().authenticated()` or `denyAll()` at the end of the configuration.
- **Trap:** "`if (user.isAdmin())` sprinkled through the code is authorization." Hard to audit, hard to change, easy to miss.
