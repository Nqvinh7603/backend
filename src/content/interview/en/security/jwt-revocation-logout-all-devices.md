---
title: "How do you revoke a JWT before it expires and design “log out of all devices”?"
level: senior
access: max
order: 360
subtopic: sessions-tokens
tier: extended
tags: [jwt, revocation, logout]
posts: [xac-thuc-session-cookie-va-jwt]
related: [refresh-token-rotation-reuse-detection, session-vs-jwt-authentication, resource-server-jwt-validation-checklist]
quiz:
  question: "A user clicks log out of all devices. Access tokens live 10 minutes and refresh tokens are stored server-side. What is the right approach?"
  options:
    - "Remove the token from the current device's `localStorage`"
    - "Change the JWT signing secret, logging out every user"
    - "Do nothing and wait for access tokens to expire"
    - "Revoke all of the user's refresh tokens and bump `token_version`"
  answer: 3
  why: "Deleting on the client is not logout; a stolen token still works. Revoking refresh tokens stops new tokens being issued, and `token_version` makes old access tokens fail at once instead of waiting for expiry."
  wrong:
    - "That removes one copy on one device. Other devices and any stolen token keep working."
    - "It does revoke, but the whole system is logged out for one user's request. Revocation must be per user."
    - "While refresh tokens stay valid, each device simply gets a new access token after 10 minutes."
---

## Short answer

The server can't delete a JWT it has issued; it can only reject it using some state it keeps itself. Keep access tokens short, 5–10 minutes, and store refresh tokens on the server.

```mermaid
flowchart TD
  L["Log out all devices"] --> R["Revoke all refresh tokens"]
  L --> V["token_version + 1<br/>written to Redis"]
  A["Old access token<br/>with ver claim"] --> C{"ver lower than<br/>Redis value?"}
  V --> C
  C -->|"yes"| U["401"]
```

**3 points to say:**

1. Deleting the token on the client isn't logging out.
2. One session: a denylist by `jti`.
3. All devices: bump `token_version`.

## 1. Revoke the refresh tokens and bump `token_version`

A user loses their phone, opens the laptop and clicks "Log out of all devices". The server revokes all of the user's refresh tokens, then raises `token_version` from 3 to 4. The access token on the phone hasn't expired, but it carries `ver` = 3, so its next request is rejected at this line:

```java
if (jwt.<Long>getClaim("ver") < userRepo.tokenVersion(userId)) throw new InvalidTokenException();
```

You need both steps. If you forget to revoke the refresh tokens, the phone just refreshes and gets a new access token with `ver` = 4.

## 2. Logging out one device with a `jti` denylist

When the user only logs out of the current device, revoke that device's refresh token and put the access token's `jti` in a Redis denylist. Other devices stay logged in, because `token_version` hasn't changed. Each request costs one extra Redis lookup.

## 3. Sensitive endpoints should check revocation on every request

For revocation to take effect at once, every request has to do one more lookup. Transfers and password changes are worth that cost. Ordinary read endpoints can skip it and accept that an old token works for up to 10 more minutes.

Between the two, the app can cache `token_version` for a few seconds to take load off Redis. Revocation is then late by those same few seconds.

## Follow-up questions

- **How long does a denylist entry live?** The token's remaining lifetime, then it expires by itself.
- **Should a password change log out every device?** Yes, revoke the refresh tokens and bump `token_version`.
- **Trap:** Deleting the token from `localStorage` only makes that browser forget it. A stolen copy can still call the API until it expires.
