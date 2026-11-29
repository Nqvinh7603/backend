---
title: "How do authentication and authorization differ, and what about 401 vs 403?"
level: junior
access: free
order: 110
subtopic: foundations
tags: [authentication, authorization, http-status]
posts: [xac-thuc-session-cookie-va-jwt, phan-quyen-rbac-sso-va-oauth2, spring-security-rest-jwt-resource-server]
related: [rbac-abac-permission-checks, spring-security-filter-chain-jwt-filter, idor-object-level-authorization]
---

## Short answer

**Authentication** (AuthN) answers **"who are you"**: checking passwords, tokens, certificates. **Authorization** (AuthZ) answers **"what may you do"** on a specific resource. AuthN always comes before AuthZ. Missing or invalid identity returns **401 Unauthorized**; a known identity without enough permission returns **403 Forbidden**.

## 1. How do the two concepts differ?

| Criterion | Authentication | Authorization |
|---|---|---|
| Question | Who is calling? | What are they allowed to do? |
| Input | Credentials (password, JWT, mTLS) | Identity + permissions + resource |
| Error | 401 | 403 |
| Example | Login, JWT verification | `hasAuthority('orders:write')`, owner checks |

"401 Unauthorized" is a historical misnomer in HTTP: it really means **"unauthenticated"**.

## 2. Where does Spring Security handle them?

- **`AuthenticationEntryPoint`**: an unauthenticated request (no token, expired, bad signature) → 401, with `WWW-Authenticate: Bearer error="invalid_token"` on a resource server.
- **`AccessDeniedHandler`**: authenticated, but the `AuthorizationManager` denies (`hasAuthority`, `@PreAuthorize`) → 403.
- Both are driven by **`ExceptionTranslationFilter`** in the filter chain, before the controller.

## 3. Should you return 404 instead of 403?

For someone else's resource (`/orders/124`), many systems return **404** so as **not to reveal that it exists**. It's a deliberate choice that must be consistent across the API.

## 4. How do you configure both layers in Spring Security?

```java
http.authorizeHttpRequests(auth -> auth
    .requestMatchers("/auth/**").permitAll()                // no login needed
    .requestMatchers(HttpMethod.DELETE, "/users/**").hasAuthority("users:delete")
    .anyRequest().authenticated());                          // login only

@PreAuthorize("hasRole('ADMIN') or #userId == authentication.name")   // needs @EnableMethodSecurity
UserResponse getUser(String userId) { ... }
```

URL rules do the coarse check in the filter chain; `@PreAuthorize` checks in more detail at the method level, including by parameter.

## Summary

- AuthN: who you are; AuthZ: what you may do.
- 401: not authenticated; 403: not permitted.
- Spring: `AuthenticationEntryPoint` → 401, `AccessDeniedHandler` → 403.
- Other users' resources: consider 404.

## Follow-up questions

- **Expired token: 401 or 403?** 401; the client refreshes and retries. With 403, refreshing won't help.
- **How many layers does AuthZ have?** Two: function-level (may you call this endpoint) and object-level (may you touch this record); missing the second is IDOR.
- **Where do AuthN and AuthZ live?** AuthN can be delegated to an IdP (OIDC); AuthZ usually stays in the service that owns the data.
- **Trap:** "Return 403 for every security error." Clients can't tell when to re-login versus when they're truly forbidden.
