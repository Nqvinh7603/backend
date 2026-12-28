---
title: "How do you configure CORS in Spring Boot? Globally or per controller?"
level: mid
access: pro
order: 380
subtopic: web-mvc
tags: [cors, spring-mvc, spring-security]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [cors-browser-vs-postman, servlet-filter-vs-handlerinterceptor]
quiz:
  question: "`addCorsMappings` is configured correctly. After adding Spring Security, the browser's `OPTIONS` preflight gets a 401. Why?"
  options:
    - "`addCorsMappings` does not work with `@RestController`"
    - "Browsers send no preflight for requests with an `Authorization` header"
    - "Every controller needs `@CrossOrigin` before Security lets it through"
    - "The Security filter runs before Spring MVC and blocks the preflight, which carries no token"
  answer: 3
  why: "A preflight carries no cookie or token. The Spring Security filter runs before Spring MVC, so it rejects the request before the MVC CORS configuration runs. Enable `http.cors()` so CORS is handled first."
  wrong:
    - "`addCorsMappings` applies to every Spring MVC controller, `@RestController` included."
    - "The opposite: an `Authorization` header is exactly why the browser sends a preflight."
    - "`@CrossOrigin` is handled by Spring MVC too, so it still sits behind the Security filter."
---

## Short answer

CORS is a browser rule: JavaScript from another origin can read a response only if the server allows it. Configure it for the whole app with `addCorsMappings` and keep `@CrossOrigin` for exceptions. With Spring Security, also enable `http.cors()`.

| Way | Scope |
|---|---|
| `@CrossOrigin` | One controller or method |
| `WebMvcConfigurer.addCorsMappings` | Whole app, by path |
| `http.cors()` | Required with Spring Security |

**3 points to say:**

1. The browser blocks; the server only declares what is allowed.
2. Global configuration is easier to control.
3. With Security, enable `http.cors()`.

## 1. `addCorsMappings` declares allowed origins for the whole app

The frontend at `https://shop.example.com` calls the API at `https://api.example.com`, and the browser console says `blocked by CORS policy`. The two addresses are different origins, so the API has to state that the shop is allowed:

```java
@Configuration
class WebConfig implements WebMvcConfigurer {
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
            .allowedOrigins("https://shop.example.com")
            .allowedMethods("GET", "POST", "PUT", "DELETE")
            .allowCredentials(true);
    }
}
```

Kept in one place, adding or removing an origin is a one-line change. With `@CrossOrigin` spread over twenty controllers, one is easily missed. Use it only when an endpoint needs its own rule, such as a widget that other sites embed.

## 2. Spring Security answers the `OPTIONS` preflight with 401

Before a request with an `Authorization` header, the browser sends an `OPTIONS` request to ask whether the server allows it. That request carries no cookie or token. The Security filter runs before Spring MVC, sees no login and returns 401, so `addCorsMappings` never gets to run.

Add `http.cors(Customizer.withDefaults())` to the `SecurityFilterChain`. Security then handles CORS before authentication and reuses the MVC configuration.

## 3. `allowedOrigins("*")` can't be combined with `allowCredentials(true)`

Spring throws an exception for this pair, because it would let any website call the API with the user's cookies. List each origin. For many subdomains, use `allowedOriginPatterns("https://*.example.com")`.

## Follow-up questions

- **Why does Postman work while the browser fails?** Postman does not apply CORS.
- **Which requests need no preflight?** Simple ones, such as a `GET` with no custom headers.
- **Trap:** Don't treat CORS as protection for the API. With `curl` there is no browser to block anything, so an endpoint without authentication still returns data to anyone.
