---
title: "What is CORS, and why does Postman reach the API while the browser reports a CORS error?"
level: mid
access: free
order: 140
subtopic: http-network
tags: [cors, browser, security, http]
posts: [web-va-rest-api]
related: [http-methods-get-post-put-delete, http-vs-https-tls-handshake]
quiz:
  question: "JS on `app.com` sends a simple (form) `POST` to `api.com` and the browser reports a CORS error. Did the request reach the server?"
  options:
    - "No: the browser blocks the request before sending it"
    - "No: the server rejects it because the `Origin` is not on its list"
    - "Yes, but the server rolls back when it sees an unknown origin"
    - "Yes: the server processed it; the browser only blocks JS from reading the response"
  answer: 3
  why: "For a simple request, CORS only stops JS from reading the result; the request still arrives and runs. So CORS does not protect an API; only a request needing a preflight that fails is never sent."
---

## Short answer

**CORS** is a **browser** rule: JS on origin A can read a response from origin B only when B returns a matching **`Access-Control-Allow-Origin`**. Postman, curl and backend services are not browsers, so nothing blocks them: **CORS does not protect your API**.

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

1. A simple request **still reaches the server**; the browser only **blocks JS from reading** the response. Real protection is **authentication and authorization**.
2. For a non-"simple" request the browser first sends a **preflight `OPTIONS`**; if the preflight fails, the real request is **never sent**.
3. With Spring Security, enable **`http.cors(...)`**; never use **`*` with credentials**.

## 1. What is an origin?

**Origin = scheme + host + port.** `https://app.example.com` and `https://api.example.com` are two different origins.

## 2. How does a simple request differ from a preflight?

- **Simple request** (GET/POST with simple headers and content types): the browser sends it, then checks the response headers before letting JS read it.
- **Preflight**: for `PUT/DELETE`, `Content-Type: application/json`, an `Authorization` header and so on, the browser first sends **`OPTIONS`** with `Access-Control-Request-Method/Headers`. If the server doesn't return the allowing headers, the real request **is never sent**.

## 3. How do you configure it in Spring?

```java
@Bean
CorsConfigurationSource corsConfigurationSource() {
    var c = new CorsConfiguration();
    c.setAllowedOrigins(List.of("https://app.example.com"));
    c.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
    c.setAllowedHeaders(List.of("Authorization", "Content-Type"));
    c.setAllowCredentials(true);
    c.setMaxAge(3600L);                        // cache the preflight for 1 hour
    var src = new UrlBasedCorsConfigurationSource();
    src.registerCorsConfiguration("/api/**", c);
    return src;
}
```

With Spring Security, turn on **`http.cors(...)`**; otherwise the authentication filter blocks the `OPTIONS` preflight before it reaches the CORS config: the most common mistake.

## 4. Security notes?

- `allowCredentials(true)` **doesn't work with `*`**. Don't echo the request's `Origin` header back: that lets any site read data with the user's cookies.
- **CORS doesn't stop CSRF**: a simple form POST still carries cookies. Use `SameSite` cookies and CSRF tokens.

## 5. What ways does Spring offer to configure CORS?

| Way | Scope | Note |
|---|---|---|
| `@CrossOrigin` | One controller/method | Quick, but origins end up scattered across the code |
| `WebMvcConfigurer.addCorsMappings` | All of Spring MVC | Doesn't apply to requests Spring Security rejects first |
| `CorsFilter` | Filter layer | When you don't use Spring Security |
| `CorsConfigurationSource` + `http.cors(...)` | Spring Security | The way to go when Security is present |

Move the origin list into **per-environment properties** (dev, staging, prod). For wildcard subdomains with credentials use `setAllowedOriginPatterns("https://*.example.com")`, not `*`.

## Follow-up questions

- **Debugging CORS errors?** Check the Network tab for what the `OPTIONS` request returned; CORS errors often hide the real error, like a `401` or a `500` without headers.
- **Can you avoid CORS entirely?** Serve frontend and API from one origin through a reverse proxy (`/api` → backend).
- **What is `maxAge` for?** Fewer preflights, lower latency for SPAs.
- **Trap:** "Strict CORS protects the API from unknown clients." Only browsers obey CORS; authentication and authorization are the real protection.
