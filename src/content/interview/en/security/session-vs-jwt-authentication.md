---
title: "When do you choose session cookies vs JWT, and are sessions really hard to scale?"
level: mid
access: free
order: 60
tags: [session, jwt, authentication]
posts: [xac-thuc-session-cookie-va-jwt]
related: [spa-token-storage-cookie-flags, jwt-revocation-logout-all-devices, refresh-token-rotation-reuse-detection]
---

## Short answer

A session keeps state on the server; the client only holds a random session ID in a cookie — instant revocation, simple, ideal for same-domain web apps. A JWT is a self-contained signed token that any service with the public key can verify without a DB call — good for APIs serving mobile clients, many services or many organizations. The price of JWT is that it's hard to revoke before it expires. Sessions aren't hard to scale: you just need a shared session store such as Redis.

## Deep dive

| Criterion | Session | JWT (short-lived access token) |
|---|---|---|
| State | Server (Redis/DB) | Inside the token |
| Revocation | Delete the key | Wait for expiry or use a denylist |
| Per request | One Redis read (~0.5 ms) | Signature check, no I/O |
| Size | ~32-byte ID | 500 bytes – several KB |
| Multi-service/domain | Needs a gateway or shared store | Natural |
| CSRF | Yes (cookie) | No, if sent in a header |

### "Sessions don't scale" is outdated

The problem only appears when sessions live in each instance's memory and you need sticky sessions. With Spring Session + Redis, every instance reads the same store; a single Redis node handles tens of thousands of ops per second. Most systems never hit that limit.

### Basic auth

Sends `username:password` Base64 on every request — acceptable only over HTTPS for internal machine-to-machine calls; no logout, no MFA, the password travels constantly. Not for end users.

### Practical choices

- Monolithic web app or BFF: `HttpOnly` session cookie.
- Mobile + microservices: 5–15 minute JWT access token + rotating refresh token stored server-side.
- Many systems use both: the browser holds a session with the BFF, the BFF holds tokens to call downstream APIs.

## Tips & follow-ups

- Follow-up: "JWT is stateless, so how do you log out?" → short-lived tokens + revoking the refresh token, or a `jti` denylist.
- Strong point: once you check a denylist on every request, you have state again — consider sessions from the start.
- Mention that JWT size inflates every request header; stuffing permissions into the token can exceed proxies' 8 KB header limit.
- **Common misconception:** "JWT is more secure than sessions" — they solve different problems; a JWT stored in the wrong place is riskier.
