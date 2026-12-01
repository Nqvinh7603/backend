---
title: "How do authentication and authorization differ, and what about 401 vs 403?"
level: junior
access: free
order: 110
subtopic: foundations
tags: [authentication, authorization, http-status]
posts: [xac-thuc-session-cookie-va-jwt, phan-quyen-rbac-sso-va-oauth2, spring-security-rest-jwt-resource-server]
related: [rbac-abac-permission-checks, spring-security-filter-chain-jwt-filter, idor-object-level-authorization]
quiz:
  question: "A logged-in user with a valid JWT and role `USER` calls `DELETE /admin/users/5`, which is admin-only. Which status should the API return?"
  options:
    - "403, since we know who it is but they lack permission"
    - "401, since the user does not have admin rights"
    - "400, since the request is invalid for this role"
    - "401, so the client refreshes the token and retries"
  answer: 0
  why: "401 means not authenticated (token missing or broken), and refreshing then retrying may work. 403 means we know who it is but they lack permission, so refreshing does not help."
---

## Short answer

**Authentication** answers **"who are you"**, **authorization** answers **"what may you do"**, and AuthN always comes first. Identity unknown → **401**; known but not allowed → **403**.

```mermaid
flowchart TD
  R["Request arrives"] --> N{"Do we know you?"}
  N -->|"no, invalid, expired"| U["401 Unauthorized"]
  N -->|"yes"| Z{"Enough permission?"}
  Z -->|"no"| F["403 Forbidden"]
  Z -->|"yes"| OK["Handle request"]
```

**3 points to say:**

1. **AuthN** checks credentials (password, JWT, certificate); **AuthZ** checks permission on a specific resource.
2. **401**: the client logs in again or refreshes and retries; **403**: refreshing will not help.
3. Spring: **`AuthenticationEntryPoint`** → 401, **`AccessDeniedHandler`** → 403; for someone else's resource consider returning **404**.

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

## Follow-up questions

- **Expired token: 401 or 403?** 401; the client refreshes and retries. With 403, refreshing won't help.
- **How many layers does AuthZ have?** Two: function-level (may you call this endpoint) and object-level (may you touch this record); missing the second is IDOR.
- **Where do AuthN and AuthZ live?** AuthN can be delegated to an IdP (OIDC); AuthZ usually stays in the service that owns the data.
- **Trap:** "Return 403 for every security error." Clients can't tell when to re-login versus when they're truly forbidden.
