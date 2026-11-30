---
title: "Where should a SPA store tokens, and which flags should a session cookie have?"
level: mid
access: free
order: 340
subtopic: sessions-tokens
tags: [cookie, spa, token-storage]
posts: [xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, xss-vs-csrf-and-csp, csrf-protection-when-to-disable]
---

## Short answer

The safest option is **keeping tokens out of JavaScript**: use the **BFF** (Backend for Frontend) pattern, where the backend holds tokens and the browser only has a session cookie with **`HttpOnly; Secure; SameSite=Lax`**. If the SPA must hold tokens: a **short-lived access token in memory** (a JS variable) and the **refresh token in an `HttpOnly` cookie** with a narrow `Path`. **`localStorage`** is convenient, but **any XSS can read the token**.

## 1. What does each cookie flag do?

| Flag | Effect |
|---|---|
| `HttpOnly` | JS can't read it → XSS can't steal the cookie |
| `Secure` | Sent only over HTTPS |
| `SameSite=Lax` | Cross-site, sent only on top-level GET navigations; no subrequest (fetch, img, iframe, any method) carries it → less CSRF; sibling subdomains are same-site, so Lax doesn't block them; `Strict` is tighter but breaks arrivals from external links |
| `Path=/auth/refresh` | The refresh token only goes to that endpoint |
| No `Domain` | Host-only cookie, other subdomains don't get it |
| `__Host-` prefix | Enforces `Secure`, `Path=/`, no `Domain` |
| `Max-Age` | Omitted → a session cookie, gone when the browser closes |

```java
ResponseCookie c = ResponseCookie.from("__Host-SID", sessionId)
    .httpOnly(true).secure(true).sameSite("Lax").path("/")
    .maxAge(Duration.ofHours(8)).build();
response.addHeader(HttpHeaders.SET_COOKIE, c.toString());
```

## 2. How do the storage options compare?

| Location | Readable by XSS? | CSRF? | Notes |
|---|---|---|---|
| `localStorage` | Yes | No | Long-lived; a leak lasts |
| JS memory | Harder | No | Lost on reload, needs silent refresh |
| `HttpOnly` cookie | No | Yes → needs `SameSite`/CSRF token | Recommended |

## 3. Does `HttpOnly` stop XSS?

**No.** With XSS the attacker **can still call the API as the user**, even without the token. `HttpOnly` only limits the damage: the token can't be carried off and used elsewhere.

## Summary

- Best: a BFF, tokens never reach JS.
- Cookies: `HttpOnly`, `Secure`, `SameSite=Lax`, the `__Host-` prefix.
- SPA holding tokens: access token in memory, refresh token in an `HttpOnly` cookie.
- `localStorage` exposes tokens to XSS.

## Follow-up questions

- **Cookies need CSRF protection, so are they worse?** CSRF can be stopped completely (`SameSite` + tokens); XSS can't.
- **What does the IETF recommend?** A BFF for browser-based apps (the OAuth 2.0 for Browser-Based Apps document).
- **What is session fixation?** The attacker plants a session id on the victim; prevent it by changing the session id after login (Spring Security does this by default).
- **Trap:** "`SameSite` fully replaces CSRF tokens." Same-site subdomains can still send requests, and older browsers behave differently.
