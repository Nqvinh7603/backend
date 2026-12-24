---
title: "How do cookies, sessions and tokens differ?"
level: junior
access: pro
order: 310
subtopic: sessions-tokens
tags: [cookie, session, token, authentication]
posts: [xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, spa-token-storage-cookie-flags, csrf-protection-when-to-disable]
quiz:
  question: "An admin locks a user's account and must kick them out right away. Which approach does this instantly without any extra mechanism?"
  options:
    - "JWT, since the server can cancel an issued token's signature"
    - "Server-side session: delete the session and it is revoked"
    - "Delete the cookie in the user's browser from the server"
    - "Switch the login cookie to the `HttpOnly` flag"
  answer: 1
  why: "A session is state on the server, so deleting it revokes access at once. A JWT is self-contained and verified without a lookup, so it stays valid until `exp` unless you add a denylist or version."
  wrong:
    - "A signature is checked by computation with the key and cannot be cancelled per token. The token stays valid until `exp`."
    - "The server can only clear a cookie via `Set-Cookie` on the browser's next request, and a copied cookie keeps working."
    - "`HttpOnly` only stops JS from reading the cookie. The login itself stays alive."
---

## Short answer

A **cookie** is **how the browser stores and auto-sends** data, a **session** is login state **kept on the server**, a **token** (JWT) is **a signed certificate** carrying its own data.

```mermaid
flowchart TD
  C["Cookie: auto-sent channel"] -->|"carries"| S["Session ID"]
  C -->|"or carries"| T["JWT token"]
  H["Authorization header"] -->|"also carries"| T
  S -->|"server looks up"| D["Session store<br/>RAM, Redis, DB"]
  T -->|"server verifies"| V["Signature, no lookup"]
```

**3 points to say:**

1. A cookie is just a carrier.
2. Sessions revoke instantly, JWTs don't.
3. Using cookies means defending against CSRF.

## 1. What is each one?

Like going to the cinema: a **session** is your name on the list at the counter (the server keeps it), a **token** is a stamped ticket (you keep it), a **cookie** is the pocket you carry it in.

| | Stored where | Revocation |
|---|---|---|
| Session | server (DB, Redis) | delete it, done instantly |
| JWT | client | wait for expiry or add a denylist |
| Cookie | browser | a carrier, not an auth mechanism |

## 2. Which flags does a login cookie need?

```http
Set-Cookie: SESSION=abc; HttpOnly; Secure; SameSite=Lax; Path=/
```

- `HttpOnly`: JavaScript can't read it, limiting XSS damage.
- `Secure`: sent over HTTPS only.
- `SameSite=Lax`: limits sending from other sites.

## Follow-up questions

- **Can tokens live in `localStorage`?** Yes, but XSS exposes them; an `HttpOnly` cookie is safer.
- **Do sessions scale?** Yes, stored in Redis or a DB shared by all instances.
- **Trap:** "Cookies and sessions are two different ways to log in." A cookie usually is what carries the session ID.
