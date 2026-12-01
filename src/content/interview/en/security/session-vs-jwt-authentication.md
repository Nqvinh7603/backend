---
title: "When do you choose session cookies vs JWT, and are sessions really hard to scale?"
level: mid
access: free
order: 330
subtopic: sessions-tokens
tags: [session, jwt, authentication]
posts: [xac-thuc-session-cookie-va-jwt]
related: [spa-token-storage-cookie-flags, jwt-revocation-logout-all-devices, refresh-token-rotation-reuse-detection]
quiz:
  question: "A same-domain web app runs 10 instances behind a load balancer and needs instant session revocation. Someone says sessions do not scale, so use JWT. Right?"
  options:
    - "Wrong: storing sessions in a shared store like Redis scales"
    - "Right: sessions force you to use sticky sessions"
    - "Right: JWT has no I/O and revokes instantly"
    - "Wrong: sessions should live in each instance's RAM"
  answer: 0
  why: "Sessions only scale badly when held in each instance's RAM; Spring Session + Redis costs about one read per request, and deleting the key revokes. JWT is the one that is hard to revoke before `exp`."
---

## Short answer

A **session** keeps state on the server and **revokes instantly**, which suits a same-domain web app; a **JWT** is self-contained and **verifies without I/O**, which suits mobile and many services, but is **hard to revoke**. Sessions are **not hard to scale**: you just need a shared store such as Redis.

```mermaid
flowchart TD
  Q{"What is the client?"} -->|"same-domain web"| S["HttpOnly session cookie<br/>Spring Session + Redis"]
  Q -->|"mobile, many services"| J["JWT 5–15 minutes<br/>+ rotating refresh token"]
  Q -->|"both"| B["Browser ↔ BFF: session<br/>BFF ↔ API: token"]
```

**3 points to say:**

1. **Session**: the client holds a ~32-byte ID, each request does one Redis read (~0.5 ms), and **deleting the key revokes it**.
2. **JWT**: verify the signature, no DB call; the price is **waiting for expiry or a denylist** to revoke.
3. "Sessions don't scale" is only true when sessions **live in each instance's RAM** (sticky sessions); Redis handles tens of thousands of ops/second.

## 1. How do they compare?

| Criterion | Session | JWT (short-lived access token) |
|---|---|---|
| State | Server (Redis/DB) | Inside the token |
| Revocation | Delete the key | Wait for expiry or use a denylist |
| Per request | 1 Redis read (~0.5 ms) | Signature check, no I/O |
| Size | ~32-byte id | 500 bytes – several KB |
| Multi-service/domain | Needs a gateway or shared store | Natural |
| CSRF | Yes (cookies) | No, if sent in a header |

## 2. Is "sessions don't scale" true?

Only when sessions live **in each instance's RAM**, forcing sticky sessions. With **Spring Session + Redis**, every instance reads the same store; Redis handles **tens of thousands of ops per second** on one node. Most systems never come close.

## 3. What about Basic auth?

It sends `username:password` in Base64 on **every request**: acceptable only over HTTPS for internal machine-to-machine calls. No logout, no MFA, the password travels constantly. Not for end users.

## 4. How do you choose in practice?

- **Monolith web app or BFF**: an `HttpOnly` session cookie.
- **Mobile + microservices**: 5–15-minute JWT access tokens + rotating server-side refresh tokens.
- **Both**: the browser holds a session with the BFF, and the BFF holds tokens for backend APIs.

## Follow-up questions

- **If JWTs are stateless, how do you log out?** Short-lived tokens + revoking refresh tokens, or a `jti` denylist.
- **Already checking a denylist on every request?** Then you have state again; consider sessions from the start.
- **What's the harm in big JWTs?** Larger headers on every request; stuffing permissions in can exceed proxies' 8 KB limits.
- **What parts does a JWT have?** `header.payload.signature`, each Base64URL-encoded. The payload is **only encoded, not encrypted**: anyone can read it, so never put passwords or sensitive data in it.
- **Trap:** "JWTs are more secure than sessions." They solve different problems; a JWT stored in the wrong place is riskier.
