---
title: "How do XSS and CSRF differ, and how does CSP help against XSS?"
level: junior
access: free
order: 220
subtopic: web-attacks
tags: [owasp, xss, csrf, csp]
posts: [tan-cong-web-va-owasp-top-10]
related: [csrf-protection-when-to-disable, spa-token-storage-cookie-flags, owasp-top-10-spring-boot]
---

## Short answer

**XSS** (cross-site scripting) means an attacker **gets a script to run in your page**: it can do anything the user can and read the DOM and tokens in `localStorage`. **CSRF** means **another site tricks the browser into sending a request with the victim's cookies**; the attacker can't read the response. Defend against XSS with **context-aware output encoding** and **CSP**; against CSRF with **CSRF tokens** and `SameSite` cookies. **XSS beats every CSRF defense.**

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

## Summary

- XSS: foreign script running in your origin.
- CSRF: another site sending requests with the victim's cookies.
- Against XSS: encode output, sanitize, CSP with nonces.
- With XSS, CSRF tokens are useless.

## Follow-up questions

- **Do CSRF tokens help once there's XSS?** No; same-origin script can read the token.
- **Can CSP replace encoding?** No; CSP is a second line of defense.
- **Why not change data with GET?** GETs get prefetched, cached and logged, and an image tag can trigger one: easy CSRF.
- **Trap:** "`HttpOnly` cookies stop XSS." They only stop reading the cookie; the script still sends requests as the user.
