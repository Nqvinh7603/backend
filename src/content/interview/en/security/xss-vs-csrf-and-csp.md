---
title: "How do XSS and CSRF differ, and how does CSP help against XSS?"
level: junior
access: free
order: 220
subtopic: web-attacks
tags: [owasp, xss, csrf, csp]
posts: [tan-cong-web-va-owasp-top-10]
related: [csrf-protection-when-to-disable, spa-token-storage-cookie-flags, owasp-top-10-spring-boot]
quiz:
  question: "A page has an XSS hole, but every form has a proper CSRF token. Can the attacker send a change-email request as the user?"
  options:
    - "No, since the CSRF token blocks all forged requests"
    - "No, since `SameSite=Lax` blocks requests from scripts"
    - "Only if the victim clicks a malicious link on another site"
    - "Yes, since a same-origin script can read the CSRF token and send it"
  answer: 3
  why: "XSS runs inside your own origin, so it can read the token, and the browser sends cookies as for a real request. CSRF defenses only work against other origins; XSS must be stopped with output encoding and CSP."
---

## Short answer

**XSS** is **foreign script running inside your page**, able to do anything the user can; **CSRF** is **another site tricking the browser into sending a request with the cookie**, without the attacker reading the response. Fight XSS with **output encoding** and **CSP**; fight CSRF with **CSRF tokens** and `SameSite`.

```mermaid
flowchart TD
  X["XSS: injected script"] --> XO["Runs in your origin"]
  XO --> XR["Reads DOM, tokens,<br/>acts as the user"]
  C["CSRF: evil.com page"] --> CB["Browser auto-sends cookie"]
  CB --> CR["Request goes through,<br/>response unreadable"]
```

**3 points to say:**

1. Against XSS: **auto-escaping templates** (`th:text`, not `th:utext`), **whitelist sanitizing** for HTML, a CSP with a **nonce or hash**.
2. A CSP with `'unsafe-inline'`/`'unsafe-eval'` is nearly useless; run **`Report-Only`** first, then enforce.
3. **XSS beats every CSRF defence**: a same-origin script can read the CSRF token.

## 1. How do they differ?

| Criterion | XSS | CSRF |
|---|---|---|
| Exploits | A page trusting unencoded data | The browser attaching cookies automatically |
| Attacker | Runs code in your origin | Can only send requests, not read responses |
| Defense | Output encoding, HTML sanitizing, CSP, `HttpOnly` | CSRF tokens, `SameSite`, `Origin` checks |

Kinds of XSS: **stored** (saved in the DB, e.g. comments), **reflected** (from the query string), **DOM-based** (JS setting `innerHTML` from `location.hash`).

## 2. How do you prevent XSS?

- **Auto-escaping templates**: Thymeleaf `th:text` is safe, `th:utext` isn't. React escapes by default, except `dangerouslySetInnerHTML`.
- **When HTML must be allowed** (rich text): sanitize with a whitelist library such as the OWASP Java HTML Sanitizer.
- **JSON APIs** return the correct `Content-Type: application/json`.

## 3. What does an effective CSP look like?

```http
Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-r4nd0m';
  object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```

- **Nonces or hashes** for scripts; avoid `'unsafe-inline'` and `'unsafe-eval'`, which make CSP nearly useless against XSS.
- **`Content-Security-Policy-Report-Only`** first to collect violation reports, then enforce.
- **`frame-ancestors`** prevents clickjacking (framing your page to trick clicks).

## Follow-up questions

- **Do CSRF tokens help once there's XSS?** No; same-origin script can read the token.
- **Can CSP replace encoding?** No; CSP is a second line of defense.
- **Why not change data with GET?** GETs get prefetched, cached and logged, and an image tag can trigger one: easy CSRF.
- **Trap:** "`HttpOnly` cookies stop XSS." They only stop reading the cookie; the script still sends requests as the user.
