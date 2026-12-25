---
title: "How do RestTemplate, WebClient and RestClient differ? Which one should you use?"
level: mid
access: pro
order: 400
subtopic: web-mvc
tags: [restclient, webclient, resttemplate]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-mvc-vs-webflux-when-to-use, spring-boot-embedded-tomcat-thread-per-request]
quiz:
  question: "A new app uses Spring Boot 3.2, Spring MVC and JPA. It must call another service's REST API synchronously. Which client fits?"
  options:
    - "`RestTemplate`, because it is the only synchronous client"
    - "`WebClient` with `.block()`, because it is always faster"
    - "`RestClient`: synchronous, fluent API, no WebFlux needed"
    - "Hand-written `HttpURLConnection` code, to stay light"
  answer: 2
  why: "`RestClient` arrived in Spring Framework 6.1 (Boot 3.2): synchronous like `RestTemplate` but with a fluent API like `WebClient`. It is the choice for new code in a Spring MVC app."
  wrong:
    - "`RestClient` is synchronous too, and `RestTemplate` is only maintained, with no new features."
    - "`.block()` still holds a waiting thread like a synchronous client, and it pulls in the WebFlux library."
    - "Hand-written code loses the JSON conversion, error handling and interceptors Spring already gives you."
---

## Short answer

All three call another service over HTTP. **RestTemplate**: synchronous, older API, maintenance only. **WebClient**: non-blocking, reactive. **RestClient** (Spring 6.1): synchronous with a fluent API, the fit for new code in a Spring MVC app.

| | RestTemplate | WebClient | RestClient |
|---|---|---|---|
| Style | Blocking | Non-blocking | Blocking |
| API | Template methods | Fluent | Fluent |
| Since | Spring 3 | Spring 5 | Spring 6.1 |

**3 points to say:**

1. New MVC app: use `RestClient`.
2. `WebClient` for WebFlux or streaming.
3. Always set timeouts yourself.

## 1. What does the code look like?

```java
RestClient client = RestClient.builder().baseUrl("https://api.pay.example").build();

Payment payment = client.get()
    .uri("/payments/{id}", id)
    .retrieve()
    .body(Payment.class);
```

A 4xx/5xx response throws an exception by default; change that with `.onStatus(...)`.

## 2. When do you pick WebClient?

When the app runs on **WebFlux**, needs streaming or calls many APIs in parallel. In an MVC app, `WebClient` with `.block()` works but needs the extra `spring-webflux` library.

## 3. Must RestTemplate be removed now?

No. Old code keeps working; it just gets no new features. `RestClient.create(restTemplate)` lets you move over step by step.

## Follow-up questions

- **Why set a timeout?** Without one, a hanging API holds your thread forever. Set both connect and read timeouts.
- **What is an HTTP interface?** An interface annotated with `@GetExchange`; Spring generates a client that runs on `RestClient` or `WebClient`.
- **Trap:** "`WebClient` is always faster." With `.block()` in an MVC app it still holds a thread, like `RestClient`.
