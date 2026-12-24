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
  wrong:
    - "Lacking a permission is 403. 401 is for when authentication fails, and here the JWT is valid."
    - "400 is for a malformed request or bad data. This request is well-formed; the caller just lacks the permission."
    - "A refreshed token still carries role `USER`, so the retry is blocked the same way."
---

## Short answer

**Authentication** answers **"who are you"**, **authorization** answers **"what may you do"**. Not knowing who you are is **401**; known but lacking permission is **403**.

```mermaid
flowchart TD
  R["Request arrives"] --> N{"Do we know you?"}
  N -->|"no, invalid, expired"| U["401 Unauthorized"]
  N -->|"yes"| Z{"Enough permission?"}
  Z -->|"no"| F["403 Forbidden"]
  Z -->|"yes"| OK["Handle request"]
```

**3 points to say:**

1. Authentication always comes first.
2. 401: logging in again may work; 403: pointless.
3. Someone else's resource may return 404.

## 1. How do the two differ?

Like entering an office building: security checks your staff card (who you are); the card only opens your own floor (what you may do).

| | Authentication | Authorization |
|---|---|---|
| Question | who are you | what may you do |
| Checks | password, JWT, certificate | roles, permissions on a resource |
| Error | 401 | 403 |

## 2. Where does Spring Security handle it?

- `AuthenticationEntryPoint`: not authenticated → 401.
- `AccessDeniedHandler`: authenticated, missing permission → 403.

```java
http.authorizeHttpRequests(a -> a.requestMatchers("/admin/**").hasRole("ADMIN")
                                 .anyRequest().authenticated());
```

## 3. Should you return 404 instead of 403?

For someone else's resource (`/orders/123` isn't yours), return 404 so you don't reveal the record exists.

## Follow-up questions

- **What does an expired token return?** 401; the client refreshes and retries.
- **Where do per-record permissions go?** In the service layer, e.g. `@PreAuthorize` checking ownership.
- **Trap:** "Logged in but lacking permission returns 401." That's 403, because the server knows who you are.
