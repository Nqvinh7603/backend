---
title: "How do you revoke a JWT before it expires and design “log out of all devices”?"
level: senior
access: pro
order: 470
subtopic: sessions-tokens
tags: [jwt, revocation, logout]
posts: [xac-thuc-session-cookie-va-jwt]
related: [refresh-token-rotation-reuse-detection, session-vs-jwt-authentication, resource-server-jwt-validation-checklist]
---

## Short answer

A JWT is **self-contained**, so it can't be "deleted"; it can only be invalidated by **some state the resource server checks**. The foundation: **very short access tokens** (5–10 minutes) + **server-side refresh tokens** that can be revoked. For immediate cut-off add a **`jti` denylist** in Redis (TTL = remaining lifetime), or a per-user **`token_version`/`sessions_valid_after`**. "Log out of all devices" = revoke all the user's refresh tokens + bump the version.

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

## Summary

- JWTs can't be deleted; you need state to check.
- Short access tokens + revocable refresh tokens.
- One session: a `jti` denylist; all devices: `token_version`.
- Trade revocation delay against per-request cost.

## Follow-up questions

- **What happens on password change?** Run the same log-out-everywhere flow, optionally keeping the current session.
- **Does the denylist grow forever?** No, entries only live until the token's `exp`.
- **Which approach to choose?** By endpoint risk: how much revocation delay is acceptable, and at what per-request cost.
- **Trap:** "Deleting the token on the client is logging out." A stolen token stays valid until it expires.
