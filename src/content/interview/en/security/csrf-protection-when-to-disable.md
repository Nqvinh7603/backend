---
title: "How does CSRF work, and when is it okay to disable CSRF in Spring Security?"
level: mid
access: pro
order: 530
subtopic: web-attacks
tags: [csrf, spring-security, cors]
posts: [tan-cong-web-va-owasp-top-10, spring-security-rest-jwt-resource-server]
related: [xss-vs-csrf-and-csp, spa-token-storage-cookie-flags, owasp-top-10-spring-boot]
---

## Short answer

**CSRF** (cross-site request forgery) only exists when **the browser attaches credentials automatically**: cookies, Basic auth, client certificates. If the API authenticates with an **`Authorization: Bearer`** header that JS must add itself, another site can't make the browser send the token, so **disabling CSRF is reasonable**. If you use **session cookies** (even an SPA calling REST), **keep CSRF on**.

## 1. How does Spring Security defend against CSRF?

`CsrfFilter` issues a token and requires every unsafe request (POST/PUT/PATCH/DELETE) to send it back in a header or form field. An attacking page **can't read the token** thanks to the Same-Origin Policy. That's also why **GET must be safe** (no data changes): GETs aren't CSRF-checked.

## 2. How do you configure an SPA with session cookies?

```java
http.csrf(csrf -> csrf
    .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
    .csrfTokenRequestHandler(new SpaCsrfTokenRequestHandler()));
```

JS reads the `XSRF-TOKEN` cookie and sends an `X-XSRF-TOKEN` header (double-submit). Since **Spring Security 7** (Spring Boot 4), **`csrf.spa()`** packages this setup; in version 6 you wire it yourself. Add a second layer: `SameSite=Lax` cookies and `Origin` header checks.

## 3. Reviewing a PR: CSRF off + CORS `*` + `th:utext`?

- **CSRF off** in an app with form login/sessions: opens CSRF. Acceptable only if Bearer tokens are all that's left.
- **CORS `*`**: can't be combined with `allowCredentials(true)` (browsers block it); people "fix" it by reflecting every `Origin` with credentials, which is worse. Use an origin whitelist.
- **`th:utext`** renders unescaped HTML: **stored XSS**, and XSS defeats every CSRF defense. Use `th:text` or sanitize.

Verdict: request changes, each point with a reason and a fix.

## Summary

- CSRF needs credentials the browser attaches itself (cookies).
- Bearer tokens in headers: CSRF can be disabled.
- Session cookies: keep CSRF; SPAs use double-submit (`csrf.spa()` in Spring Security 7).
- XSS breaks every CSRF defense.

## Follow-up questions

- **Does CORS prevent CSRF?** No; CORS only decides whether JS can read the response; a simple form POST is still sent.
- **A crisp way to explain CSRF?** "Ambient credentials" the browser attaches by itself, instead of memorizing "REST means CSRF off".
- **Do login/logout need CSRF protection?** Yes: login CSRF forces the victim into the attacker's account.
- **Trap:** "REST APIs always disable CSRF." Wrong if they authenticate with cookies.
