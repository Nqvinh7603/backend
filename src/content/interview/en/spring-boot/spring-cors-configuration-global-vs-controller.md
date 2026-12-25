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

CORS is a **browser** rule: a page on another origin can read the response only if the server returns headers that allow it. Spring has `@CrossOrigin` per controller and `addCorsMappings` for the whole app. With Spring Security, also enable `http.cors()`.

| Way | Scope |
|---|---|
| `@CrossOrigin` | One controller or method |
| `WebMvcConfigurer.addCorsMappings` | Whole app, by path |
| `http.cors()` | Required with Spring Security |

**3 points to say:**

1. The browser blocks; the server only declares what is allowed.
2. Global configuration in one place is easier to control.
3. With Security, enable `http.cors()`.

## 1. How is the global configuration written?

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

## 2. Why is it still blocked with Spring Security?

The `OPTIONS` **preflight** carries no cookie or token, so the Security filter rejects it before Spring MVC sees it. Enable `http.cors(Customizer.withDefaults())` so CORS is handled first.

## 3. What is the common mistake?

`allowedOrigins("*")` together with `allowCredentials(true)` is rejected by Spring with an exception. List the exact origins or use `allowedOriginPatterns`.

## Follow-up questions

- **Why does Postman work while the browser fails?** Postman does not apply CORS.
- **What is a preflight?** An `OPTIONS` request the browser sends first to ask whether the server allows the call.
- **Trap:** "CORS protects the API from strangers." No; it only stops JavaScript on another page from reading the response. Protecting the API is the job of authentication.
