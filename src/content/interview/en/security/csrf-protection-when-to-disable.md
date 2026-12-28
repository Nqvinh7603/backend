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

CSRF happens when the browser sends credentials by itself, as it does with cookies. An API that takes `Authorization: Bearer` set by JS can disable CSRF protection. One that uses a session cookie must keep it on.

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

## 1. A hidden form on a strange page

You are logged in to `bank.com`, then you open another page that contains this HTML:

```html
<form action="https://bank.com/transfer" method="post">
  <input type="hidden" name="to" value="attacker">
  <input type="hidden" name="amount" value="5000000">
</form>
<script>document.forms[0].submit()</script>
```

The browser submits the form and attaches the `bank.com` cookie by itself, unless the `SameSite` flag stops it. The server sees a valid session and moves the money. The attacker never needs to know what's in the cookie.

## 2. A token the strange page can't read

Spring Security requires a CSRF token on every request that changes data. The strange page can send a form, but it can't read the token from `bank.com`, so the request gets a 403.

```java
http.csrf(c -> c.spa());   // SPA with a session cookie (Spring Security 7)
http.csrf(c -> c.disable());   // only when authenticating with Bearer tokens
```

With `spa()` the token sits in an `XSRF-TOKEN` cookie; your JS reads it and sends it back in the `X-XSRF-TOKEN` header.

The second line is only right when JS sets the `Authorization` header itself. Put the JWT in a cookie and the browser sends it automatically again, so CSRF protection has to stay.

## 3. CORS still lets the form reach the server

CORS decides whether another page's JS may read the response. The form POST above needs no preflight request, so it reaches the server and is processed as usual.

Accepting only JSON isn't a guarantee either: a `text/plain` form can send a body that looks like JSON, and a server that doesn't check `Content-Type` will take it.

## Follow-up questions

- **Is `SameSite=Lax` enough?** It stops form POSTs from other sites, but GET links still carry the cookie and subdomains count as the same site. Keep the CSRF token too.
- **What if the page has an XSS hole?** The attacker's script runs inside your own page and can read the token, so the CSRF token no longer helps.
- **Trap:** Disabling CSRF because "this API is REST" while users log in with a session cookie. Look at how credentials are sent; the API style doesn't matter.
