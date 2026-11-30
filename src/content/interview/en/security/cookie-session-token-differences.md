---
title: "How do cookies, sessions and tokens differ?"
level: junior
access: free
order: 310
subtopic: sessions-tokens
tags: [cookie, session, token, authentication]
posts: [xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, spa-token-storage-cookie-flags, csrf-protection-when-to-disable]
---

## Short answer

The three are **not the same kind of thing**, so you don't pick one of three. A **cookie** is the browser's **storage and transport mechanism**: the server asks it to store a string, and the browser **sends it back automatically** on every request to that domain. A **session** is **login state stored on the server**; the client only holds a random **session ID** (usually in a cookie). A **token** (such as a JWT) is a **self-contained, signed credential** the server can verify without looking up any state; it can travel in the `Authorization` header or also sit in a cookie.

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

## 3. What do the cookie flags protect?

- **`HttpOnly`**: JavaScript can't read it, limiting damage from XSS.
- **`Secure`**: sent only over HTTPS.
- **`SameSite=Lax`**: on cross-site requests the cookie is sent only with top-level GET navigations (clicking a link); every subrequest (fetch/XHR, img, iframe, any method) goes without it, reducing CSRF. Sibling subdomains (`a.example.com`, `b.example.com`) are same-site, so Lax doesn't stop CSRF from them; `Strict` is tighter, `None` must come with `Secure`.
- **`Path`, `Domain`, `Max-Age`**: scope and lifetime; the `__Host-` prefix forces `Secure`, `Path=/` and no `Domain`.

## Summary

- A cookie is a channel; a session is server state; a token is a self-contained credential.
- Sessions usually travel in cookies; tokens can travel in a header or a cookie.
- Sessions revoke instantly; JWTs verify without a lookup but are hard to revoke.
- Login cookie: `HttpOnly; Secure; SameSite=Lax`.

## Follow-up questions

- **Do mobile apps use cookies?** They can, but it isn't natural; they usually keep the token in the Keychain/Keystore and send it in a header.
- **What do cookies make you worry about that headers don't?** CSRF, because the browser sends cookies automatically; an `Authorization` header is never sent automatically.
- **Trap:** "Cookies are insecure, tokens are safer." A token in `localStorage` can be read by any XSS; an `HttpOnly` cookie cannot.

::::deep[How browsers currently handle SameSite and third-party cookies]
- A cookie **without `SameSite`**: Chrome treats it as `Lax`; other browsers don't behave identically, so always set it explicitly instead of relying on defaults.
- **Third-party cookies** (sent when another page embeds your site): Safari and Firefox block them by default; Chrome still allows them but users can turn them off. Don't make login depend on them; if you must be embedded, use `Partitioned` cookies (CHIPS), giving each embedding site its own cookie jar.
- `SameSite` works by **site** (the registrable domain, like `shop.vn`), not by **origin**: a request from `a.shop.vn` to `api.shop.vn` is same-site, so `SameSite` doesn't stop CSRF from a compromised subdomain.
::::
