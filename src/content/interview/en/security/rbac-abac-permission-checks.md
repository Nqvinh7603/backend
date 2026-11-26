---
title: "What is RBAC, what are its limits, and why check permissions rather than roles?"
level: mid
access: pro
order: 90
tags: [rbac, abac, authorization, spring-security]
posts: [phan-quyen-rbac-sso-va-oauth2, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [authentication-vs-authorization-401-403, idor-object-level-authorization, resource-server-jwt-validation-checklist]
---

## Short answer

RBAC assigns permissions to roles and roles to users — easy to administer when access follows job function. Code should check permissions (`orders:refund`), not roles (`ADMIN`): adding a role or changing what a role can do is then just data, not a code change and redeploy. RBAC's limit is that it can't express contextual rules like "only edit orders of my own branch" — that needs ABAC or ownership checks.

## Deep dive

### The model

`users ⟷ user_roles ⟷ roles ⟷ role_permissions ⟷ permissions`. At login, collect the permissions of all roles into `GrantedAuthority` objects.

```java
@PreAuthorize("hasAuthority('orders:refund')")
public void refund(Long orderId) { ... }
```

### `hasRole` vs `hasAuthority`

`hasRole('ADMIN')` adds a prefix and actually checks the authority `ROLE_ADMIN`. `hasAuthority('ADMIN')` checks the exact string `ADMIN`. Classic bug: store the role as `ADMIN`, then use `hasRole` → always 403.

### RBAC limits and ABAC

- **Role explosion**: `MANAGER_HCM`, `MANAGER_HN_READONLY`... when you squeeze context into roles.
- **ABAC** decides on attributes of the user (department), the resource (owner, status) and the environment (time, IP). In Spring: `@PreAuthorize("@orderPolicy.canEdit(authentication, #id)")` or a custom `AuthorizationManager`. At scale, use a policy engine (OPA, Cedar) or ReBAC (OpenFGA, Google Zanzibar style).

### Permissions in the JWT or looked up per request?

- In the JWT: no I/O, but revocation lags until expiry and tokens grow.
- Looked up per request: changes apply immediately, but you need a cache (Caffeine/Redis, 1–5 minute TTL, evict on change).
- In practice: the JWT carries coarse scopes/roles; fine-grained permissions come from a cache in the service that owns the data. Avoid checking (method, path) permissions in the DB on every request without caching — the DB becomes a bottleneck and path patterns drift from real routes.

## Tips & follow-ups

- Follow-up: "When permissions change, are logged-in users affected immediately?" → depends on where permissions live; explain the revocation-delay trade-off.
- Strong point: separate function-level (permission) from object-level (ownership) — RBAC doesn't replace ownership checks.
- Mention deny-by-default: `anyRequest().authenticated()` or `denyAll()` at the end of the config.
- **Common misconception:** "`if (user.isAdmin())` scattered through the code is authorization" — hard to audit, hard to change, easy to miss.
