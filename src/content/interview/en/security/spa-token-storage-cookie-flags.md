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

Safest is **keeping tokens out of JavaScript**: use a **BFF**, so the browser only holds an **`HttpOnly; Secure; SameSite=Lax`** session cookie. Tokens in **`localStorage`** can be read by any XSS.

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

## 1. How do the storage options compare?

Like leaving your house key: `localStorage` is under the doormat, anyone in the yard takes it; an `HttpOnly` cookie is a safe only the postman (the browser) can open.

| Storage | XSS can read it? | Note |
|---|---|---|
| `localStorage` | yes | easiest, riskiest |
| JS memory | yes, while the page is open | gone on reload |
| `HttpOnly` cookie | can't read it | needs CSRF protection |
| BFF | JS never sees tokens | the backend keeps them |

## 2. What do the cookie flags do?

- `HttpOnly`: JavaScript can't read it.
- `Secure`: sent over HTTPS only.
- `SameSite=Lax`: limits sending from other sites.
- `__Host-` prefix: exact host only, `Path=/`, no domain attribute.

## 3. Does `HttpOnly` stop XSS?

No. Malicious script can still call APIs from the page, and the browser attaches the cookie; it just can't **steal** the cookie and take it elsewhere.

## Follow-up questions

- **What is a BFF?** Backend-for-frontend: a small server in front of the APIs that keeps tokens and gives the browser a cookie.
- **Where does the refresh token go?** An `HttpOnly` cookie whose `Path` points only to `/auth/refresh`.
- **Trap:** "An `HttpOnly` cookie means no more XSS worries." XSS still sends requests as the user; fix XSS at the root.
