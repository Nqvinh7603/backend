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

For a same-domain web app choose sessions, since you can revoke them at once. For mobile or many services choose JWT and accept that revoking early is hard. Sessions kept in Redis scale fine.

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

## 1. Locking an account: instant with sessions, delayed with JWT

An admin locks an account at 9:00. With sessions the browser only holds a short ID; the server deletes the session from Redis and the next request gets a 401.

With JWT the token sits on the client and carries its own data. One issued at 8:59 with a 15-minute lifetime works until about 9:14, because the API only checks the signature and `exp`. Blocking it at once takes a denylist lookup on every request, and that gives up the advantage of no I/O.

## 2. Ten instances share sessions in Redis

Sessions are hard to scale when each instance keeps them in its own RAM. A user logs in on instance 1, the next request reaches instance 2 and looks logged out, so the load balancer needs sticky sessions.

Spring Session moves this data to Redis, where any instance can read it. That costs one Redis read per request, about 0.5 ms, and Redis handles tens of thousands of operations a second. If Redis dies nobody is logged in, so give it a standby.

## 3. Choose by the kind of client

A same-domain web app that needs instant logout uses an `HttpOnly` session cookie. Mobile apps, many APIs or third parties use short-lived JWTs with a refresh token. With both, the browser keeps a session with a BFF (a backend dedicated to the frontend), and the BFF calls the APIs with a token.

## Follow-up questions

- **What about Basic auth?** It sends the password on every request, so it only suits internal tools over HTTPS.
- **Do sessions need CSRF protection?** Yes, because the browser attaches the cookie to requests by itself.
- **Trap:** Moving to JWT only because the app has many instances. Redis already solves that, while JWT brings the problem of revoking tokens.
