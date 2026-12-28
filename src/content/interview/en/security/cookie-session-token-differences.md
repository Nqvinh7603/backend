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

A session is login state kept on the server. A token such as a JWT carries its own data plus a signature, and the client keeps it. A cookie is data the browser stores and sends automatically; it can carry a session ID or a token.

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

## 1. The cookie carries the session ID, the server keeps the session

The user logs in with the right password, so the server creates a session in Redis or a DB, records which user it belongs to, and returns this header:

```http
Set-Cookie: SESSION=abc; HttpOnly; Secure; SameSite=Lax; Path=/
```

From then on the browser sends `SESSION=abc` with every request to the site. The server looks `abc` up to find out who it is. The cookie only carries the code `abc`.

The header should have all three flags:

- `HttpOnly`: JavaScript can't read the cookie, which limits XSS damage.
- `Secure`: sent over HTTPS only.
- `SameSite=Lax`: limits sending it with requests from other sites.

## 2. A JWT keeps working until `exp` after the account is locked

If the server issues a JWT there is nothing to look up. The token already holds the user id and an `exp` time; the server checks the signature and lets the request in if it matches and hasn't expired. The client sends it in the `Authorization` header, or in a cookie as well.

So when an admin locks a user, a token already issued works until `exp`, unless you add a denylist. With a session, delete the record on the server and the next request is rejected.

For a website with one backend, choose sessions: they are simple and you can kick someone out at once. JWTs fit when several services must check the caller themselves without asking a shared session store.

## Follow-up questions

- **Can tokens live in `localStorage`?** Yes, but XSS exposes them. An `HttpOnly` cookie is safer.
- **Do sessions work with several instances?** Yes, keep them in Redis or a DB that all instances share.
- **Trap:** Comparing cookies and sessions as two ways to log in. They usually work together, with the cookie carrying the session ID.
