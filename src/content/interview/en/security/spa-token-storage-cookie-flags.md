---
title: "Where should a SPA store tokens, and which flags should a session cookie have?"
level: mid
access: pro
order: 340
subtopic: sessions-tokens
tier: extended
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
  wrong:
    - "The script still runs in the page and can call APIs. `HttpOnly` only hides the cookie's value from JS."
    - "`document.cookie` does not return cookies flagged `HttpOnly`."
    - "`HttpOnly` hides the cookie from JS on any protocol, and `Secure` keeps it from being sent over plain HTTP."
---

## Short answer

The safest choice is to keep tokens out of JavaScript: a backend (BFF) holds them and the browser only has an `HttpOnly; Secure; SameSite=Lax` session cookie. A token in `localStorage` can be read by any XSS script.

```mermaid
flowchart TD
  Q{"Can you run a BFF?"} -->|"yes"| B["BFF holds tokens<br/>browser: session cookie"]
  Q -->|"no"| A["Access token<br/>in a JS variable"]
  A --> R["Refresh token: HttpOnly cookie<br/>Path=/auth/refresh"]
  X["localStorage"] -->|"avoid"| L["XSS reads it, long exposure"]
```

**3 points to say:**

1. A BFF is the best option.
2. An SPA holding tokens: access token in memory.
3. `HttpOnly` doesn't stop XSS.

## 1. `localStorage`, a JavaScript variable and an `HttpOnly` cookie

`localStorage.getItem("access_token")` is all a malicious script needs to take the token. It also stays there after the tab is closed, which makes this the easiest option and the riskiest.

An access token in a JavaScript variable is better: it disappears on reload, and a script can only take it while the page is open. The refresh token lives longer, so put it in an `HttpOnly` cookie that JavaScript can't read. The browser sends cookies on its own, so you then need CSRF protection.

If you can run a BFF, choose it, because both tokens stay on the server.

## 2. Flags on the session cookie

- `HttpOnly`: JavaScript can't read the cookie.
- `Secure`: sent over HTTPS only.
- `SameSite=Lax`: not sent with POST requests from other sites, but still sent when a user clicks a link to yours.
- `__Host-` prefix: requires `Secure`, `Path=/` and no `Domain`, so another subdomain can't overwrite it.

A refresh token cookie with `Path=/auth/refresh` can't use the `__Host-` prefix.

## 3. XSS can still send requests despite `HttpOnly`

The malicious script runs inside your own page. It calls `fetch("/api/orders")`, the browser attaches the cookie, and the server can't tell it from a real action. `HttpOnly` only keeps the script from copying the cookie's value to another machine. Stopping XSS takes output escaping and a CSP.

## Follow-up questions

- **What is a BFF?** Backend-for-frontend: a small server in front of the APIs that keeps the tokens and gives the browser a session cookie.
- **A reload loses the access token. Then what?** The SPA calls `/auth/refresh`, the cookie goes along, and the server returns a new access token.
- **Trap:** If you move tokens into cookies and forget CSRF protection, another site can make the browser send requests with the user's cookie attached.
