---
title: "How do cookies, sessions and tokens differ?"
level: junior
access: free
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
---

## Short answer

The three are **not the same kind of thing**: a **cookie** is the browser's **channel** that stores and auto-sends data, a **session** is login state **on the server**, a **token** (JWT) is a **signed, self-contained credential**. A cookie can carry a session ID or a token.

```mermaid
flowchart TD
  C["Cookie: auto-sent channel"] -->|"carries"| S["Session ID"]
  C -->|"or carries"| T["JWT token"]
  H["Authorization header"] -->|"also carries"| T
  S -->|"server looks up"| D["Session store<br/>RAM, Redis, DB"]
  T -->|"server verifies"| V["Signature, no lookup"]
```

**3 points to say:**

1. **A cookie is only a channel**; sessions usually travel in a cookie, tokens in a header or a cookie.
2. **Sessions revoke instantly** (delete on the server); a **JWT** verifies without a lookup but is **hard to revoke** before it expires.
3. Login cookie: **`HttpOnly; Secure; SameSite=Lax`**; cookies mean worrying about **CSRF**, while a token in `localStorage` leaks on **XSS**.

## 1. Which question does each one answer?

| | Cookie | Session | Token (JWT) |
|---|---|---|---|
| What it is | A channel to store and send data | Login data on the server | A signed credential |
| Where it lives | The browser | The server (RAM, Redis, DB) | The client |
| Server lookup needed | No (it's only a channel) | Yes, by session ID | No, verify the signature |
| Revocation | Delete the cookie on the client | Delete the session, done instantly | Hard before expiry |

## 2. What does a session login flow look like?

```http
POST /login                      → server creates a session, stores {userId: 42} in Redis
HTTP/1.1 200 OK
Set-Cookie: SID=k3J9x...; HttpOnly; Secure; SameSite=Lax; Path=/

GET /orders                      → the browser sends it automatically
Cookie: SID=k3J9x...             → server looks up Redis: userId 42
```

With a token, the client attaches it itself: `Authorization: Bearer eyJhbGciOi...`; the server verifies the signature and reads `sub` from the token.

A login cookie should be `HttpOnly; Secure; SameSite=Lax`. For what each flag blocks, see [Where a SPA should store tokens, and which cookie flags to set](/en/interview/security/spa-token-storage-cookie-flags/).

## Follow-up questions

- **Do mobile apps use cookies?** They can, but it isn't natural; they usually keep the token in the Keychain/Keystore and send it in a header.
- **What do cookies make you worry about that headers don't?** CSRF, because the browser sends cookies automatically; an `Authorization` header is never sent automatically.
- **Trap:** "Cookies are insecure, tokens are safer." A token in `localStorage` can be read by any XSS; an `HttpOnly` cookie cannot.

::::deep[How browsers currently handle SameSite and third-party cookies]
- A cookie **without `SameSite`**: Chrome treats it as `Lax`; other browsers don't behave identically, so always set it explicitly instead of relying on defaults.
- **Third-party cookies** (sent when another page embeds your site): Safari and Firefox block them by default; Chrome still allows them but users can turn them off. Don't make login depend on them; if you must be embedded, the cookie needs `SameSite=None; Secure`, ideally `Partitioned` (CHIPS), giving each embedding site its own cookie jar.
::::
