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
  wrong:
    - "With a session cookie the browser attaches it even to requests another site triggers, REST-style API or not."
    - "CORS only stops another site's JS from reading the response. A cross-site form POST still reaches the server with the cookie."
    - "Another site can still post a JSON-shaped body as a `text/plain` form; a server that does not strictly check `Content-Type` accepts it."
---

## Short answer

**CSRF** only happens when **the browser sends credentials by itself**, like cookies. An API using **`Authorization: Bearer`** set by JS **can disable CSRF**; one using a **session cookie** must **keep it on**.

```mermaid
flowchart TD
  Q{"Browser auto-sends<br/>credentials?"} -->|"yes: cookie, Basic, cert"| On["Keep CSRF on"]
  Q -->|"no: Bearer header"| Off["Disabling CSRF is fine"]
  On -->|"SPA calling REST"| SPA["Double-submit<br/>csrf.spa()"]
  On -->|"server-rendered form"| F["Token in the form"]
```

**3 points to say:**

1. "It's REST, disable CSRF" is wrong with cookies.
2. CORS does not stop CSRF.
3. GET must never change data.

## 1. How does CSRF happen?

Like someone tricking you into stamping a paper while you carry the company seal: the seal (cookie) goes with you automatically, the attacker just needs you to click a link.

- A malicious page builds a form posting to `bank.com/transfer`.
- The browser attaches `bank.com`'s cookie by itself.
- The server thinks you sent it.

## 2. How does Spring Security prevent it?

Every state-changing request must carry a **CSRF token** that the malicious page can't read (thanks to the Same-Origin Policy).

```java
http.csrf(c -> c.spa());   // SPA with a session cookie (Spring Security 7)
http.csrf(c -> c.disable());   // only when authenticating with Bearer tokens
```

## 3. Why doesn't CORS stop CSRF?

CORS only stops other pages from **reading** the response; a request with cookies still reaches the server and is processed.

## Follow-up questions

- **Is `SameSite=Lax` enough?** It cuts much of the risk but doesn't fully replace a CSRF token.
- **What does XSS do?** XSS can read the token, breaking every CSRF defense.
- **Trap:** "REST APIs don't need CSRF protection." It depends on how credentials are sent, not the API style.
