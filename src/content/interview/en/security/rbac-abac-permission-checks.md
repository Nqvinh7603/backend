---
title: "What is RBAC, what are its limits, and why check permissions rather than roles?"
level: mid
access: pro
order: 410
subtopic: authorization
tags: [rbac, abac, authorization, spring-security]
posts: [phan-quyen-rbac-sso-va-oauth2, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [authentication-vs-authorization-401-403, idor-object-level-authorization, resource-server-jwt-validation-checklist]
---

## Short answer

**RBAC** (role-based access control) assigns permissions to roles and roles to users: easy to administer when access follows job titles. Code should **check permissions** (`orders:refund`), **not roles** (`ADMIN`): adding a role or changing a role's permissions is then just data, not a code change and redeploy. RBAC **can't express contextual conditions** like "only edit orders of my own branch": that needs **ABAC** or ownership checks.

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

## Summary

- RBAC: permissions to roles, roles to users.
- Code checks permissions, not roles.
- `hasRole` adds `ROLE_`.
- Contextual conditions: ABAC or ownership checks.

## Follow-up questions

- **Do permission changes affect logged-in users immediately?** It depends where permissions live; state the revocation-delay trade-off.
- **Can RBAC replace ownership checks?** No; keep function-level (permissions) separate from object-level (ownership).
- **What should the default be?** Deny-by-default: `anyRequest().authenticated()` or `denyAll()` at the end of the configuration.
- **Trap:** "`if (user.isAdmin())` sprinkled through the code is authorization." Hard to audit, hard to change, easy to miss.
