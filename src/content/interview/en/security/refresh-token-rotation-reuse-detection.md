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
    - "With rotation R1 dies after its first exchange, expired or not. Issuing again hands a fresh token to a thief."
    - "Whoever holds R2 may be the thief who exchanged R1 first, and they would keep access."
    - "If the sender of R1 is the thief, the server just gave them the live token. It cannot tell a retry from theft."
---

## Short answer

**Short access tokens** (5–15 minutes), **long refresh tokens stored on the server**. **Rotation**: each refresh invalidates the old token; an old token **coming back** is a sign it was **stolen**.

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

## 1. How does the refresh flow work?

Like a parking ticket swapped each time you go in or out: if someone brings an already-swapped ticket, it was copied, so the car park locks that car until the real owner verifies.

- The client sends R1 → the server issues a new access token + R2 and marks R1 used.
- Someone sends R1 again → two parties hold tokens from the same "family".
- The server revokes the whole family, forcing a new login.

## 2. Why SHA-256 and not BCrypt?

A refresh token is already a long random string that can't be guessed; a fast hash is enough so a leaked DB can't reuse tokens. Slow BCrypt is only needed for human-chosen passwords.

## 3. Where do implementations go wrong?

Two simultaneous refreshes with R1 can both succeed. Use one conditional UPDATE:

```sql
UPDATE refresh_token SET used_at = now() WHERE token_hash = ? AND used_at IS NULL;
-- 0 rows affected: already used → treat as stolen
```

## Follow-up questions

- **Are access tokens stored on the server?** No, they're self-contained and short-lived.
- **Where does the refresh token go?** Only to `/auth/refresh`, in an `HttpOnly` cookie with a narrow `Path`.
- **Trap:** "Just rejecting R1 is enough." The thief may hold R2; revoke the whole family.
