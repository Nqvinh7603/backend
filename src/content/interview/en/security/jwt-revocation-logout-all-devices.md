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

A JWT is **self-contained**, so it can't be "deleted", only invalidated by **some state the server checks**. The foundation: **short access tokens** (5–10 minutes) and **refresh tokens stored on the server**.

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

## 1. How does "log out of all devices" work?

Like changing your house locks: every old key stops working, without collecting each one.

- Revoke all of the user's refresh tokens.
- Bump the user's `token_version`; access tokens with the old version are rejected at once.

```java
if (jwt.<Long>getClaim("ver") < userRepo.tokenVersion(userId)) throw new InvalidTokenException();
```

## 2. How do the options compare?

| Approach | Revocation | Cost per request |
|---|---|---|
| Wait for expiry | up to 10 minutes late | none |
| `jti` denylist in Redis | instant, one token | one Redis lookup |
| `token_version` | instant, all tokens | version lookup (cacheable) |

## 3. What's the trade-off?

Faster revocation means more lookups per request. Sensitive endpoints (transfers, password change) deserve the check; ordinary reads may accept waiting for expiry.

## Follow-up questions

- **How long does a denylist entry live?** The token's remaining lifetime, then it expires by itself.
- **Should a password change log out every device?** Yes, bump `token_version`.
- **Trap:** "Deleting the token from `localStorage` is logging out." A stolen token still works until it expires.
