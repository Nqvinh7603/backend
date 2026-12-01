---
title: "Where should a SPA store tokens, and which flags should a session cookie have?"
level: mid
access: free
order: 340
subtopic: sessions-tokens
tags: [cookie, spa, token-storage]
posts: [xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, xss-vs-csrf-and-csp, csrf-protection-when-to-disable]
quiz:
  question: "The refresh token sits in an `HttpOnly; Secure` cookie. The page has an XSS hole. What can the attacker do?"
  options:
    - "Nothing, since `HttpOnly` fully blocks XSS"
    - "Not read the cookie, but send requests as the user"
    - "Read the cookie via `document.cookie` and send it out"
    - "Read the cookie only when the page runs over plain HTTP"
  answer: 1
  why: "`HttpOnly` only stops JS from reading the cookie; the script can still call APIs from the page and the browser attaches the cookie. It prevents token theft, not XSS."
---

## Short answer

The safest option is **keeping tokens out of JavaScript**: use a **BFF**, and the browser only holds a session cookie **`HttpOnly; Secure; SameSite=Lax`**. If the SPA must hold tokens: **access token in memory**, **refresh token in an `HttpOnly` cookie** with a narrow `Path`; with **`localStorage`** any XSS can read it.

```mermaid
flowchart TD
  Q{"Can you run a BFF?"} -->|"yes"| B["BFF holds tokens<br/>browser: session cookie"]
  Q -->|"no"| A["Access token<br/>in a JS variable"]
  A --> R["Refresh token: HttpOnly cookie<br/>Path=/auth/refresh"]
  X["localStorage"] -->|"avoid"| L["XSS reads it, long exposure"]
```

**3 points to say:**

1. A **BFF** is best: the backend holds the tokens and JS never sees them.
2. Cookie flags: **`HttpOnly`** (JS can't read), **`Secure`**, **`SameSite=Lax`** (reduces CSRF), the **`__Host-`** prefix (host-only, `Path=/`).
3. **`HttpOnly` does not stop XSS**: the script can still send requests as the user, it just can't **steal** the cookie.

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

## Follow-up questions

- **Cookies need CSRF protection, so are they worse?** CSRF can be stopped completely (`SameSite` + tokens); XSS can't.
- **What does the IETF recommend?** A BFF for browser-based apps (the OAuth 2.0 for Browser-Based Apps document).
- **What is session fixation?** The attacker plants a session id on the victim; prevent it by changing the session id after login (Spring Security does this by default).
- **Trap:** "`SameSite` fully replaces CSRF tokens." Same-site subdomains can still send requests, and older browsers behave differently.
