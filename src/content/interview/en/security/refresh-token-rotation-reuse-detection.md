---
title: "Why do we need refresh tokens, and how does rotation with reuse detection work?"
level: mid
access: pro
order: 350
subtopic: sessions-tokens
tags: [refresh-token, jwt, token-rotation]
posts: [refresh-token-xoay-vong-va-phan-quyen-spring, xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, jwt-revocation-logout-all-devices, spa-token-storage-cookie-flags]
---

## Short answer

**Access tokens are short-lived** (5–15 minutes) so a leak does little harm and no DB lookup is needed; **refresh tokens are long-lived** (days to weeks), **stored server-side so they can be revoked**, and used to get new access tokens without logging in again. **Rotation** means each refresh invalidates the old token and issues a new one in the same "family". If an already-used token shows up again, that's **a sign of theft** → revoke the whole family.

## 1. The schema and the refresh flow?

```sql
CREATE TABLE refresh_token (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL,
  family_id UUID NOT NULL, token_hash CHAR(64) UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ
);
```

`/auth/refresh`: compute `sha256(token)` and look it up.

- **Unused, unexpired**: set `used_at`, issue a new token with the same `family_id`.
- **Already used**: revoke **the whole family**, return 401, write an audit log.

## 2. Why store a hash, and why SHA-256 rather than BCrypt?

- **Store a hash**: a DB leak doesn't leak usable tokens.
- **SHA-256 is enough**: the token is 256 random bits from `SecureRandom`, impossible to brute-force, so no slow function is needed.
- **BCrypt doesn't fit**: its random salt makes lookup by hash impossible (you'd scan every row), and it costs ~100 ms CPU each time.

## 3. Where do implementations go wrong?

- **Race conditions**: two tabs refreshing at once → one looks like reuse and the user is logged out. Use `UPDATE ... SET used_at = now() WHERE id = ? AND used_at IS NULL` (check rows affected), with a **grace period** of a few seconds returning the same new token.
- **No absolute expiry** for the family: endless rotation becomes a permanent session.
- **Forgetting to revoke the family** on password change/logout.
- **Returning the refresh token in a JSON body** to an SPA instead of an `HttpOnly` cookie.
- **Never cleaning the table**: millions of rows; add a job deleting expired tokens.

## 4. How does an access token differ from a refresh token?

| Criterion | Access token | Refresh token |
|---|---|---|
| Used for | Calling APIs | Getting a new access token |
| Lifetime | 5–15 minutes | A few days to a few weeks |
| Sent | On every request, `Authorization` header | Only to `/auth/refresh` |
| Stored by server | No | Yes (hashed), so it can be revoked |

Example: a user is locked at 10:00 and the access token is valid until 10:15. For those 15 minutes the token still calls APIs, but the next refresh is rejected. The shorter the token, the smaller the gap.

## Summary

- Short access tokens; long, revocable refresh tokens.
- Each refresh: invalidate the old token, issue a new one in the family.
- An old token reused: revoke the whole family.
- Store the token's SHA-256; handle races with a conditional UPDATE.

## Follow-up questions

- **Should refresh tokens be JWTs?** No need; random opaque strings are better since you query the DB anyway.
- **What are reuse detection's limits?** It only fires when both the thief and the real user use the token.
- **Showing "active sessions"?** Bind refresh tokens to a client/device so each one can be revoked.
- **Trap:** "With refresh tokens, 24-hour access tokens are fine." That defeats the point of short-lived tokens.
