---
title: "How does CSRF work, and when is it okay to disable CSRF in Spring Security?"
level: mid
access: pro
order: 230
subtopic: web-attacks
tags: [csrf, spring-security, cors]
posts: [tan-cong-web-va-owasp-top-10, spring-security-rest-jwt-resource-server]
related: [xss-vs-csrf-and-csp, spa-token-storage-cookie-flags, owasp-top-10-spring-boot]
quiz:
  question: "A REST API authenticates with a session cookie, and the team disables CSRF because REST does not need it. What is the right assessment?"
  options:
    - "Correct, since REST is stateless and immune to CSRF"
    - "Correct, since CORS already blocks cross-domain requests"
    - "Correct, if every endpoint only accepts and returns JSON"
    - "Wrong, since the browser sends the cookie automatically, so CSRF still applies"
  answer: 3
  why: "CSRF depends on the browser sending credentials automatically, not on the API style. CORS does not stop a cookie-bearing request from reaching the server; only APIs using `Authorization: Bearer` attached by JS can disable CSRF."
---

## Short answer

**CSRF** only exists when **the browser sends credentials automatically** (cookies, Basic auth, client certificates). An API using **`Authorization: Bearer`** attached by JS **can disable CSRF**; with a **session cookie**, **keep CSRF on**.

```mermaid
flowchart TD
  Q{"Browser auto-sends<br/>credentials?"} -->|"yes: cookie, Basic, cert"| On["Keep CSRF on"]
  Q -->|"no: Bearer header"| Off["Disabling CSRF is fine"]
  On -->|"SPA calling REST"| SPA["Double-submit<br/>csrf.spa()"]
  On -->|"server-rendered form"| F["Token in the form"]
```

**3 points to say:**

1. The attacking page makes the browser send a request **with the cookie**, but it **cannot read the CSRF token** thanks to the Same-Origin Policy; so **GET must be safe**.
2. "REST means CSRF off" is wrong when you authenticate with **cookies**; SPAs use double-submit (**`csrf.spa()`** in Spring Security 7).
3. **CORS does not stop CSRF**, and **XSS breaks every CSRF defence**.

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

## Follow-up questions

- **Does CORS prevent CSRF?** No; CORS only decides whether JS can read the response; a simple form POST is still sent.
- **A crisp way to explain CSRF?** "Ambient credentials" the browser attaches by itself, instead of memorizing "REST means CSRF off".
- **Do login/logout need CSRF protection?** Yes: login CSRF forces the victim into the attacker's account.
- **Trap:** "REST APIs always disable CSRF." Wrong if they authenticate with cookies.
