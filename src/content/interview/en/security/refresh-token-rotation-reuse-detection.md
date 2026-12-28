---
title: "Why do we need refresh tokens, and how does rotation with reuse detection work?"
level: mid
access: pro
order: 350
subtopic: sessions-tokens
tags: [refresh-token, jwt, token-rotation]
posts: [refresh-token-xoay-vong-va-phan-quyen-spring, xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, jwt-revocation-logout-all-devices, spa-token-storage-cookie-flags]
quiz:
  question: "Rotation is on: refresh token R1 was already exchanged for R2. Later the server receives R1 again. What should it do?"
  options:
    - "Issue new tokens, since R1 has not expired"
    - "Reject R1 but keep R2 valid for the user"
    - "Revoke the whole family, since two parties hold the token"
    - "Return R2 again in case of a network retry"
  answer: 2
  why: "A used token coming back means theft, but the server cannot tell which party is real. Revoking the whole family forces a fresh login; rejecting only R1 lets a thief who may hold R2 keep going."
  wrong:
    - "With rotation R1 is invalid after its first exchange, expired or not. Issuing again hands a fresh token to a thief."
    - "Whoever holds R2 may be the thief who exchanged R1 first, and they would keep access."
    - "If the sender of R1 is the thief, the server just gave them the live token. It cannot tell a retry from theft."
---

## Short answer

Access tokens live briefly (5–15 minutes) so a leak does little harm; refresh tokens live long and have a server record, so they can be revoked. Each refresh invalidates the old token. An old token sent again is a sign of theft.

```mermaid
flowchart TD
  R["POST /auth/refresh"] --> H["Look up by sha256 token"]
  H --> Q{"Token already used?"}
  Q -->|"no"| N["Mark used_at<br/>issue new, same family"]
  Q -->|"yes"| X["Revoke whole family<br/>401 + audit log"]
```

**3 points to say:**

1. An old token returning: revoke the whole family.
2. Store the token's SHA-256, not the token.
3. Stop races with a conditional UPDATE.

## 1. A reused refresh token revokes the whole family

The access token expires after 15 minutes and the app sends refresh token R1 to `/auth/refresh`. The server marks R1 as used and returns a new access token with R2. R1 and R2 belong to one family, the chain of tokens that started from a single login.

The next day the server receives R1 again. The app already has R2, so two parties probably hold the token. The server can't tell which is the real user, so it revokes the whole family and asks for a new login.

## 2. SHA-256 is enough for a refresh token

A refresh token is a long random string, 32 bytes for example, so nobody can guess it from its hash. If the DB leaks, the attacker only has hashes, which the server won't accept. BCrypt is slow in order to protect passwords people choose. It also adds a random salt, so you couldn't look a token up by hash in a `WHERE` clause.

## 3. Stop two requests from exchanging the same refresh token

Two requests send R1 at the same moment. If the code reads `used_at` and then writes it, both see an unused R1 and both get new tokens. Put the check and the write in one UPDATE:

```sql
UPDATE refresh_token SET used_at = now() WHERE token_hash = ? AND used_at IS NULL;
-- 0 rows affected: already used → treat as stolen
```

Only one request can update that row. The downside: two tabs of the real user refreshing at once get logged out, so the client must merge its refreshes.

## Follow-up questions

- **Are access tokens stored on the server?** No, the API only checks the signature and expiry.
- **Where does the refresh token go?** Only to `/auth/refresh`, in an `HttpOnly` cookie with a narrow `Path`.
- **Trap:** Rejecting R1 but leaving R2 alive. If the thief exchanged R1 first, R2 is in their hands.
