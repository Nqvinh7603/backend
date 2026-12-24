---
title: "What is CORS, and why does Postman reach the API while the browser reports a CORS error?"
level: mid
access: pro
order: 140
subtopic: http-network
tags: [cors, browser, security, http]
posts: [web-va-rest-api]
related: [http-methods-get-post-put-delete, http-vs-https-tls-handshake]
quiz:
  question: "JS on `app.com` sends a simple (form) `POST` to `api.com` (no CORS set up on the server) and the browser reports a CORS error. Did the request reach the server?"
  options:
    - "No: the browser blocks the request before sending it"
    - "No: the server rejects it because the `Origin` is not on its list"
    - "Yes, but the server rolls back when it sees an unknown origin"
    - "Yes: the server processed it; the browser only blocks JS from reading the response"
  answer: 3
  why: "For a simple request, CORS only stops JS from reading the result; the request still arrives and runs. So CORS does not protect an API; only a request needing a preflight that fails is never sent."
  wrong:
    - "Blocking before sending only happens when a preflight fails. A simple request has no preflight, so it is sent directly."
    - "If the server can reject it, the request has already arrived. And CORS is enforced by the browser; the server need not block."
    - "Servers have no rollback by origin. Whatever was written stays; only the JS cannot read the response."
---

## Short answer

**CORS** is a **browser** rule: JS on site A may only read server B's response if B allows it with **`Access-Control-Allow-Origin`**. Postman isn't blocked, so **CORS doesn't protect your API**.

```mermaid
flowchart TD
  J["JS on origin A"] --> B["browser"]
  B -->|"preflight OPTIONS if needed"| S["server origin B"]
  S -->|"Access-Control-Allow-Origin"| B
  B -->|"header matches"| OK["JS can read"]
  B -->|"no match"| X["JS read blocked"]
  P["Postman / curl"] -->|"no CORS"| S
```


**3 points to say:**

1. The request still reaches the server.
2. Complex requests send an `OPTIONS` preflight first.
3. Real protection is authentication and authorization.

## 1. What is an origin?

**Origin = scheme + host + port.** `https://app.example.com` and `https://api.example.com` are two different origins.

Like a school rule: pupils (the browser) may not open letters from another school without permission; outsiders (Postman) aren't bound by the rule at all.

## 2. What is a preflight?

For `PUT`, `DELETE`, `Content-Type: application/json` or an `Authorization` header, the browser **asks first with `OPTIONS`**. If the server doesn't answer with the allow headers, the real request **is never sent**.

## 3. How do you configure it in Spring?

```java
var c = new CorsConfiguration();
c.setAllowedOrigins(List.of("https://app.example.com"));
c.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
c.setAllowedHeaders(List.of("Authorization", "Content-Type"));
c.setAllowCredentials(true);
```

With Spring Security, enable **`http.cors(...)`**, or the preflight is blocked by the auth filter. **Never use `*` with credentials.**

## Follow-up questions

- **Can you avoid CORS entirely?** Serve the frontend and API from one origin through a reverse proxy (`/api` → backend).
- **Does CORS stop CSRF?** No; use `SameSite` cookies and CSRF tokens.
- **Trap:** "Strict CORS makes the API safe." Only browsers follow CORS.
