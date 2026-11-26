---
title: "What is CORS, and why does Postman reach the API while the browser reports a CORS error?"
level: mid
access: free
order: 120
tags: [cors, browser, security, http]
posts: [web-va-rest-api]
related: [http-methods-get-post-put-delete, http-vs-https-tls-handshake]
---

## Short answer

CORS is a **browser** mechanism that lets a server relax the same-origin policy: JavaScript on origin A may read a response from origin B only if B returns a suitable `Access-Control-Allow-Origin` header. Postman, curl or a backend service aren't browsers and don't enforce the same-origin policy — the request still reaches the server; the browser just blocks JavaScript from reading the result. So CORS is not an API protection mechanism.

## Deep dive

### Origins and the two request kinds
Origin = scheme + host + port; `https://app.example.com` and `https://api.example.com` are different origins.
- **Simple requests** (GET/POST with simple headers and content types): the browser sends them, checks the response headers, then lets JS read the result.
- **Preflight**: for `PUT/DELETE`, `Content-Type: application/json`, an `Authorization` header, etc., the browser first sends `OPTIONS` with `Access-Control-Request-Method/Headers`; the server must answer with allow headers or the real request is never sent.

### Spring configuration
```java
@Bean
CorsConfigurationSource corsConfigurationSource() {
    var c = new CorsConfiguration();
    c.setAllowedOrigins(List.of("https://app.example.com"));
    c.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
    c.setAllowedHeaders(List.of("Authorization", "Content-Type"));
    c.setAllowCredentials(true);
    c.setMaxAge(3600L); // cache the preflight
    var src = new UrlBasedCorsConfigurationSource();
    src.registerCorsConfiguration("/api/**", c);
    return src;
}
```
With Spring Security, enable `http.cors(...)` so the `OPTIONS` preflight isn't rejected by the authentication filter before CORS config runs — the most common bug.

### Security notes
- `allowCredentials(true)` cannot be combined with `*`; never reflect the request's `Origin` header blindly — that lets any site read data with the user's cookies.
- CORS does not prevent CSRF: a simple form POST is still sent with cookies. Use `SameSite` cookies and CSRF tokens.

## Tips & follow-ups

- Debugging: check the Network tab for what the `OPTIONS` request returned; CORS errors often mask the real error, like a `401` or `500` missing the headers.
- Architectural fix: serve frontend and API from the same origin via a reverse proxy (`/api` → backend) to remove CORS and preflights entirely.
- `maxAge` reduces preflights and latency for SPAs.
- **Common misconception:** strict CORS protects the API from unknown clients. Only browsers honour CORS; authentication and authorisation are the real protection.
