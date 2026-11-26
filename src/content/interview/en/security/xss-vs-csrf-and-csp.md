---
title: "How do XSS and CSRF differ, and how does CSP help against XSS?"
level: junior
access: free
order: 50
tags: [owasp, xss, csrf, csp]
posts: [tan-cong-web-va-owasp-top-10]
related: [csrf-protection-when-to-disable, spa-token-storage-cookie-flags, owasp-top-10-spring-boot]
---

## Short answer

XSS means an attacker gets a script running in your page, so it can do anything the user can and read the DOM and tokens in `localStorage`. CSRF means another site tricks the browser into sending a request with the victim's cookies; the attacker can't read the response. Prevent XSS with context-aware output encoding and CSP; prevent CSRF with CSRF tokens and `SameSite` cookies. XSS defeats every CSRF defence.

## Deep dive

| | XSS | CSRF |
|---|---|---|
| Exploits | The page trusting unencoded data | The browser attaching cookies automatically |
| Attacker | Runs code in your origin | Sends "blind" requests only |
| Defence | Output encoding, HTML sanitizing, CSP, `HttpOnly` | CSRF token, `SameSite`, `Origin` check |

XSS types: stored (saved in the DB, e.g. comments), reflected (from the query string), DOM-based (JS assigning `innerHTML` from `location.hash`).

### Preventing XSS

- Auto-escaping templates: Thymeleaf `th:text` is safe, `th:utext` is not. React escapes by default, except `dangerouslySetInnerHTML`.
- If you must allow HTML (rich text), sanitize with a whitelist library such as OWASP Java HTML Sanitizer.
- JSON APIs return a proper `Content-Type: application/json`.

### An effective CSP

```http
Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-r4nd0m';
  object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```

- Use nonces or hashes for scripts; avoid `'unsafe-inline'` and `'unsafe-eval'` — with those, CSP is nearly useless against XSS.
- Start with `Content-Security-Policy-Report-Only` to collect violation reports before enforcing.
- `frame-ancestors` prevents clickjacking.

## Tips & follow-ups

- Follow-up: "With XSS, does a CSRF token still help?" → no; a same-origin script can read the token.
- Strong point: CSP is a second line of defence, not a replacement for encoding.
- Why not use GET for state changes? GET gets prefetched, cached, logged, and an image tag can trigger it — an easy CSRF.
- **Common misconception:** "`HttpOnly` cookies stop XSS" — they only stop reading the cookie; the script can still send requests as the user.
