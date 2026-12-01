---
title: "How do you revoke a JWT before it expires and design “log out of all devices”?"
level: senior
access: pro
order: 360
subtopic: sessions-tokens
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
---

## Short answer

A JWT is **self-contained**, so it can't be "deleted", only invalidated by **some state the resource server checks**. The base is **short access tokens** (5–10 minutes) + **server-side refresh tokens**; "log out of all devices" = revoke every refresh token + **bump `token_version`**.

```mermaid
flowchart TD
  L["Log out all devices"] --> R["Revoke all refresh tokens"]
  L --> V["token_version + 1<br/>written to Redis"]
  A["Old access token<br/>with ver claim"] --> C{"ver lower than<br/>Redis value?"}
  V --> C
  C -->|"yes"| U["401"]
```

**3 points to say:**

1. **Short access tokens + revocable refresh tokens** are the base; deleting the token on the client **is not logout**.
2. One session: a **`jti` denylist** in Redis with TTL = remaining lifetime; all devices: **`token_version`** or `sessions_valid_after`.
3. Trade **revocation delay** against **per-request cost**; choose by the endpoint's risk.

## 1. How do the options compare?

| Approach | Per-request cost | Revocation delay | Note |
|---|---|---|---|
| Short `exp` only | 0 | ≤ token TTL | Simplest |
| `jti` denylist | 1 Redis `EXISTS` | Immediate | Log out one session |
| Per-user `token_version` | 1 cache read | Immediate | Log out all devices |
| Opaque token + introspection | An IdP call (cacheable) | Immediate | All state at the IdP |

## 2. How do you implement "log out of all devices"?

1. **One transaction**: `UPDATE refresh_token SET revoked_at = now() WHERE user_id = ?` and `UPDATE users SET token_version = token_version + 1`.
2. Write `user:{id}:ver` to Redis; access tokens carry a `ver` claim.
3. The resource server (a custom `OAuth2TokenValidator`) compares the token's `ver` with Redis; lower → **401**.
4. Publish an event (Kafka) so other services drop session caches and close open WebSockets.

`iat < sessions_valid_after` can replace the version, with no extra claim.

## 3. What are the trade-offs?

- A Redis check per request means JWTs **aren't stateless anymore**.
- If Redis fails: **fail-closed** (safe, hurts availability) or **fail-open** (accept risk for ≤ TTL).
- Many services: check only at the gateway, or only on sensitive endpoints (payments, password change).

## Follow-up questions

- **What happens on password change?** Run the same log-out-everywhere flow, optionally keeping the current session.
- **Does the denylist grow forever?** No, entries only live until the token's `exp`.
- **Which approach to choose?** By endpoint risk: how much revocation delay is acceptable, and at what per-request cost.
- **Trap:** "Deleting the token on the client is logging out." A stolen token stays valid until it expires.
