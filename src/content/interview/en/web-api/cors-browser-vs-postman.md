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

CORS is a browser rule: JS on origin A can only read server B's response if B allows it with `Access-Control-Allow-Origin`. Postman doesn't apply the rule.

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

1. A simple request still reaches the server.
2. Complex requests send an `OPTIONS` preflight first.
3. Real protection is authentication and authorization.

## 1. The server returns `200` but JS can't read the response

A page on `https://app.example.com` calls `fetch("https://api.example.com/products")`. The server log says `200`, while the browser console reports a CORS error.

An origin is the scheme, host and port together. These two addresses have different hosts, so they are different origins, and the browser looks for `Access-Control-Allow-Origin` in the response. Without a header that allows it, JS doesn't get the result. Postman sends the same request but never checks that header, so you see the data as usual.

A plain form POST works the same way: the server has already processed it and written the data by the time the browser stops JS from reading the result.

## 2. The `OPTIONS` preflight runs before `PUT`, `DELETE` and JSON

For `PUT`, `DELETE`, `Content-Type: application/json` or an `Authorization` header, the browser sends `OPTIONS` to ask whether the server allows it. If the answer lacks the allow headers, the real request is never sent, so the log only shows the `OPTIONS` line.

## 3. Configuring CORS alongside Spring Security

```java
var c = new CorsConfiguration();
c.setAllowedOrigins(List.of("https://app.example.com"));
c.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
c.setAllowedHeaders(List.of("Authorization", "Content-Type"));
c.setAllowCredentials(true);
```

Pass this configuration to `http.cors(...)`. A preflight carries no token, so unless CORS is handled first, the authentication filter blocks it. When `allowCredentials` is `true`, name the origins explicitly and don't use `*`.

## Follow-up questions

- **Can you avoid CORS entirely?** Yes, if the frontend and API share one origin through a reverse proxy (`/api` → backend).
- **Does CORS stop CSRF?** No; use `SameSite` cookies and CSRF tokens.
- **Trap:** Allowing a single origin doesn't make the API safe. Scripts outside a browser can still call it, and an endpoint that forgets to check permissions still leaks data.
