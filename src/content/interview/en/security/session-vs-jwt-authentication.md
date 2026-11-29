---
title: "When do you choose session cookies vs JWT, and are sessions really hard to scale?"
level: mid
access: free
order: 220
subtopic: sessions-tokens
tags: [session, jwt, authentication]
posts: [xac-thuc-session-cookie-va-jwt]
related: [spa-token-storage-cookie-flags, jwt-revocation-logout-all-devices, refresh-token-rotation-reuse-detection]
---

## Short answer

A **session** keeps state on the server, and the client only holds a **random session id in a cookie**: instant revocation, simple, ideal for same-domain web apps. A **JWT** is a **self-contained, signed** token that any service with the public key can verify without a DB call: ideal for mobile APIs, many services, many organizations. Its price is being **hard to revoke before expiry**. Sessions **aren't hard to scale**: you just need a shared session store like Redis.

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

## Summary

- Session: state on the server, instant revocation.
- JWT: self-contained, I/O-free verification, hard to revoke.
- Sessions scale fine with shared Redis.
- Same-domain web: sessions; mobile/multi-service: short JWTs + refresh tokens.

## Follow-up questions

- **If JWTs are stateless, how do you log out?** Short-lived tokens + revoking refresh tokens, or a `jti` denylist.
- **Already checking a denylist on every request?** Then you have state again; consider sessions from the start.
- **What's the harm in big JWTs?** Larger headers on every request; stuffing permissions in can exceed proxies' 8 KB limits.
- **What parts does a JWT have?** `header.payload.signature`, each Base64URL-encoded. The payload is **only encoded, not encrypted**: anyone can read it, so never put passwords or sensitive data in it.
- **Trap:** "JWTs are more secure than sessions." They solve different problems; a JWT stored in the wrong place is riskier.
