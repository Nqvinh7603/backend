---
title: "How do authentication and authorization differ, and what about 401 vs 403?"
level: junior
access: free
order: 10
tags: [authentication, authorization, http-status]
posts: [xac-thuc-session-cookie-va-jwt, phan-quyen-rbac-sso-va-oauth2, spring-security-rest-jwt-resource-server]
related: [rbac-abac-permission-checks, spring-security-filter-chain-jwt-filter, idor-object-level-authorization]
---

## Short answer

Authentication (AuthN) answers "who are you" — checking a password, token or certificate. Authorization (AuthZ) answers "what are you allowed to do" — checking permissions on a specific resource. AuthN always comes before AuthZ. Missing or invalid identity returns 401 Unauthorized; a known identity without enough rights returns 403 Forbidden.

## Deep dive

### In Spring Security

- `AuthenticationEntryPoint` runs when the request is unauthenticated (no token, expired token, bad signature) → 401, with `WWW-Authenticate: Bearer error="invalid_token"` on a resource server.
- `AccessDeniedHandler` runs when the user is authenticated but the `AuthorizationManager` denies access (`hasAuthority`, `@PreAuthorize`) → 403.
- Both are triggered by `ExceptionTranslationFilter`, inside the filter chain, before the request ever reaches a controller.

| | Authentication | Authorization |
|---|---|---|
| Question | Who is calling? | What may they do? |
| Input | Credential (password, JWT, mTLS) | Identity + permissions + resource |
| Failure | 401 | 403 |
| Example | Login, verifying a JWT | `hasAuthority('orders:write')`, ownership check |

"401 Unauthorized" is just bad naming in HTTP: it really means "unauthenticated".

### 404 instead of 403?

For someone else's resource (`/orders/124`), many systems return 404 so they don't reveal that the resource exists. That's a deliberate choice and should be consistent across the API.

## Tips & follow-ups

- Common follow-up: "Expired token — 401 or 403?" → 401; the client should refresh and retry. With 403, refreshing won't help.
- Senior point: AuthZ has two layers — function-level (may you call this endpoint) and object-level (may you touch this record); missing the second is IDOR.
- Mention that AuthN can be delegated to an IdP (OIDC) while AuthZ usually stays in the service that owns the data.
- **Common misconception:** returning 403 for every security error; the client then can't tell "log in again" from "you are truly forbidden".
