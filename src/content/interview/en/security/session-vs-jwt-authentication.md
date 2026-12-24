---
title: "When do you choose session cookies vs JWT, and are sessions really hard to scale?"
level: mid
access: pro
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
  wrong:
    - "Sticky sessions are only needed when sessions live in each instance's RAM. With a shared store any instance can serve the request."
    - "It cannot have both: instant revocation needs a denylist or version lookup on every request, which is I/O again."
    - "Kept in each instance's RAM, a request landing on another instance finds no session. That is exactly the setup that does not scale."
---

## Short answer

A **session** keeps state on the server and **revokes instantly**; a **JWT** is self-contained, **verified without a DB call**, but **hard to revoke**. Sessions **scale fine**: just store them in Redis.

```mermaid
flowchart TD
  Q{"What is the client?"} -->|"same-domain web"| S["HttpOnly session cookie<br/>Spring Session + Redis"]
  Q -->|"mobile, many services"| J["JWT 5–15 minutes<br/>+ rotating refresh token"]
  Q -->|"both"| B["Browser ↔ BFF: session<br/>BFF ↔ API: token"]
```

**3 points to say:**

1. Same-domain web apps: sessions usually fit better.
2. Mobile and many services: JWT is handier.
3. Sessions are only hard to scale when kept in RAM.

## 1. How do the two compare?

Like a gym: a session is your name in the desk's register, cross it out and you're no longer allowed in; a JWT is a pre-printed pass with an expiry, revoking it means waiting for it to expire.

| | Session | JWT |
|---|---|---|
| Client holds | a short ID | a token with data |
| Per request | one Redis read (~0.5 ms) | verify signature, no I/O |
| Revocation | delete the key, done | wait for expiry or a denylist |

## 2. Is "sessions don't scale" true?

Only when sessions live in each instance's RAM, needing sticky sessions. With Spring Session + Redis, 10 instances share one store, and Redis handles tens of thousands of operations a second.

## 3. How do you choose in practice?

- Same-domain web app needing instant logout: sessions.
- Mobile, many APIs, third parties: short JWT access tokens + refresh tokens.

## Follow-up questions

- **What about Basic auth?** It sends the password every request; only for internal tools over HTTPS.
- **Do sessions need CSRF protection?** Yes, because they travel in cookies.
- **Trap:** "Many instances force you onto JWT." Sessions in a shared Redis scale well.
