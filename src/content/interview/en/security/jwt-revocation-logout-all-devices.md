---
title: "How do you revoke a JWT before it expires and design “log out of all devices”?"
level: senior
access: pro
order: 170
tags: [jwt, revocation, logout]
posts: [xac-thuc-session-cookie-va-jwt]
related: [refresh-token-rotation-reuse-detection, session-vs-jwt-authentication, resource-server-jwt-validation-checklist]
---

## Short answer

A JWT is self-contained, so it can't be "deleted"; it can only be invalidated by some state the resource server checks. The foundation is very short access tokens (5–10 minutes) plus revocable server-side refresh tokens. For immediate cut-off add one of: a `jti` denylist in Redis with TTL equal to the remaining lifetime, or a per-user `token_version`/`sessions_valid_after`. "Log out of all devices" = revoke all the user's refresh tokens + bump the version.

## Deep dive

### Options

| Approach | Per-request cost | Revocation delay | Notes |
|---|---|---|---|
| Rely on short `exp` only | 0 | ≤ token TTL | Simplest |
| `jti` denylist | One Redis `EXISTS` | Immediate | Log out a single session |
| Per-user `token_version` | One cache read | Immediate | Log out all devices |
| Opaque token + introspection | IdP call (cacheable) | Immediate | State lives entirely in the IdP |

### "Log out of all devices"

1. In one transaction: `UPDATE refresh_token SET revoked_at = now() WHERE user_id = ?` and `UPDATE users SET token_version = token_version + 1`.
2. Write `user:{id}:ver` to Redis; access tokens carry a `ver` claim.
3. The resource server (a custom `OAuth2TokenValidator`) compares the token's `ver` with Redis; lower → 401.
4. Publish an event (Kafka) so other services drop session caches and close open WebSockets.

You can use `iat < sessions_valid_after` instead of a version — no extra claim needed.

### Trade-offs

Checking Redis per request means JWT is no longer stateless; if Redis fails, choose fail-closed (safe, hurts availability) or fail-open (accept risk for ≤ TTL). With many services, check only at the gateway or only on sensitive endpoints (payments, password change).

## Tips & follow-ups

- Follow-up: "What happens on password change?" → run the same log-out-everywhere flow, optionally keeping the current session.
- Strong point: frame it as a trade-off between revocation delay and per-request cost, then choose per endpoint risk.
- Mention the denylist only needs entries until each token's `exp`, so Redis doesn't grow forever.
- **Common misconception:** "Deleting the token on the client is logout" — a stolen token keeps working until it expires.
