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

Authentication establishes who you are; authorization decides what you may do. If the server doesn't know who you are it returns 401. If it knows and you lack permission, it returns 403.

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

## 1. A missing token gets 401, a missing role gets 403

Call `DELETE /admin/users/5` three times. The first call has no token. The API can't tell who is calling, so it returns 401. The second sends an ordinary user's JWT: the signature is right and it hasn't expired, but the role is `USER`, so the API returns 403. The third uses an admin's token and the delete goes through.

Checking a JWT or a password is authentication. Checking a role, or permission on a particular resource, is authorization.

The client uses the code to decide what comes next. On 401 it refreshes the token or logs in again, then retries. On 403 it stops, because a new token still carries role `USER`.

## 2. `AuthenticationEntryPoint` and `AccessDeniedHandler` in Spring Security

```java
http.authorizeHttpRequests(a -> a.requestMatchers("/admin/**").hasRole("ADMIN")
                                 .anyRequest().authenticated());
```

An unauthenticated request goes to `AuthenticationEntryPoint`; an authenticated one without permission goes to `AccessDeniedHandler`. Those are the two places to edit if you want different error JSON.

With only the lines above, a request without a token gets 403, because Spring Security's default entry point returns 403. Turn on `oauth2ResourceServer` with JWT and it becomes 401.

## 3. Return 404 instead of 403 to hide that an order exists

Order 123 belongs to someone else. You call `GET /orders/123` and get 403, so now you know order 123 exists. Trying other numbers would tell you roughly how many orders there are. Returning 404, exactly as for an order that doesn't exist, gives nothing away.

## Follow-up questions

- **What does an expired token return?** 401, so the client refreshes and retries.
- **Where do you check permission on a single record?** In the service layer, for example `@PreAuthorize` checking the owner.
- **Trap:** Return 401 to a logged-in user who lacks permission and the client may keep refreshing its token and calling again. This case is 403.
