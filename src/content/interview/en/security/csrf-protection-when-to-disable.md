---
title: "How does CSRF work, and when is it okay to disable CSRF in Spring Security?"
level: mid
access: pro
order: 110
tags: [csrf, spring-security, cors]
posts: [tan-cong-web-va-owasp-top-10, spring-security-rest-jwt-resource-server]
related: [xss-vs-csrf-and-csp, spa-token-storage-cookie-flags, owasp-top-10-spring-boot]
---

## Short answer

CSRF only exists when the browser sends credentials automatically — cookies, Basic auth, client certificates. If the API authenticates with an `Authorization: Bearer` header that JS must attach explicitly, another site can't make the browser send the token, so disabling CSRF is reasonable. Conversely, if you use a session cookie (even a SPA calling REST), keep CSRF on.

## Deep dive

### How Spring Security protects

`CsrfFilter` issues a token and requires every unsafe request (POST/PUT/PATCH/DELETE) to send it back in a header or form field. The attacking page can't read the token thanks to the Same-Origin Policy. That's also why GET must be safe (no state changes) — GET isn't CSRF-checked.

### A SPA with a session cookie

```java
http.csrf(csrf -> csrf
    .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
    .csrfTokenRequestHandler(new SpaCsrfTokenRequestHandler()));
```

JS reads the `XSRF-TOKEN` cookie and sends an `X-XSRF-TOKEN` header (double-submit). Since Spring Security 7 (Spring Boot 4), `csrf.spa()` packages this config; on 6 you wire the repository and request handler yourself. Add `SameSite=Lax` and an `Origin` header check as a second layer.

### Reviewing a PR: CSRF off + CORS `*` + `th:utext`

- **Disabling CSRF** in an app with form login/sessions → opens CSRF. Only acceptable if auth is purely Bearer tokens.
- **CORS `*`**: can't be combined with `allowCredentials(true)` (browsers block it); people "fix" it by reflecting any `Origin` with credentials — worse, every site can read user data. Use an explicit origin whitelist.
- **`th:utext`** renders unescaped HTML → stored XSS, and XSS defeats every CSRF defence. Use `th:text` or sanitize.

Review outcome: request changes, each point with the reason and the fix.

## Tips & follow-ups

- Follow-up: "Does CORS prevent CSRF?" → no; CORS only decides whether JS can read the response; simple requests (form POST) are still sent.
- Strong point: explain CSRF via "ambient credentials" the browser attaches automatically, instead of the rote "REST means disable CSRF".
- Mention that login and logout endpoints need CSRF protection too (login CSRF forces the victim into the attacker's account).
- **Common misconception:** "REST APIs should always disable CSRF" — wrong if authentication uses cookies.
