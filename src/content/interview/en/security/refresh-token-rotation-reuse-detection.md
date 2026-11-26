---
title: "Why do we need refresh tokens, and how does rotation with reuse detection work?"
level: mid
access: pro
order: 80
tags: [refresh-token, jwt, token-rotation]
posts: [refresh-token-xoay-vong-va-phan-quyen-spring, xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, jwt-revocation-logout-all-devices, spa-token-storage-cookie-flags]
---

## Short answer

The access token is short-lived (5–15 minutes) so a leak does little harm and no DB lookup is needed; the refresh token is long-lived (days to weeks), stored server-side so it can be revoked, and used to get new access tokens without logging in again. Rotation means every refresh invalidates the old token and issues a new one in the same "family". If an already-used token is presented again, that signals theft → revoke the whole family.

## Deep dive

### Schema

```sql
CREATE TABLE refresh_token (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL,
  family_id UUID NOT NULL, token_hash CHAR(64) UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ
);
```

`/auth/refresh` flow: compute `sha256(token)` and look it up. Unused and unexpired → set `used_at`, issue a new token with the same `family_id`. Already used → revoke the whole family, return 401, write an audit log.

### Why store a hash, and why SHA-256 rather than BCrypt?

Store a hash so a DB leak doesn't leak usable tokens. The token is 256 random bits from `SecureRandom`, so it can't be brute-forced — no slow function needed. BCrypt uses a random salt, so you can't look rows up by hash (you'd scan every row), and it costs ~100 ms of CPU per call.

### Common implementation mistakes

- **Race condition**: two tabs refresh at once → one looks like reuse and the user gets logged out. Use `UPDATE ... SET used_at = now() WHERE id = ? AND used_at IS NULL` (check rows affected) plus a grace period of a few seconds that returns the same new token.
- No `absolute expiry` on the family → endless rotation becomes a permanent session.
- Forgetting to revoke families on password change/logout.
- Returning the refresh token in a JSON body to a SPA instead of an `HttpOnly` cookie.
- Never cleaning the table → millions of rows; schedule a job to delete expired tokens.

## Tips & follow-ups

- Follow-up: "Should the refresh token be a JWT?" → no need; an opaque random string is better since you hit the DB anyway.
- Strong point: reuse detection only fires when both the thief and the real user use the token; state that limitation.
- Mention binding refresh tokens to a client/device to show "active sessions" and revoke per device.
- **Common misconception:** "With refresh tokens, a 24-hour access token is fine" — that defeats the point of short-lived tokens.
