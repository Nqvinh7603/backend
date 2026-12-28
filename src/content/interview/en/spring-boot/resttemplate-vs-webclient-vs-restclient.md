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
    - "`RestClient` is synchronous too, and `RestTemplate` gets no new features and has been deprecated since Spring 7.1."
    - "`.block()` still holds a waiting thread like a synchronous client, and it pulls in the WebFlux library."
    - "Hand-written code loses the JSON conversion, error handling and interceptors Spring already gives you."
---

## Short answer

All three call another service over HTTP. In a new Spring MVC app, use `RestClient`. `WebClient` is for reactive code, and `RestTemplate` has been deprecated since Spring 7.1.

| | RestTemplate | WebClient | RestClient |
|---|---|---|---|
| Style | Blocking | Non-blocking | Blocking |
| API | Template methods | Fluent | Fluent |
| Since | Spring 3 | Spring 5 | Spring 6.1 |

**3 points to say:**

1. New MVC app: use `RestClient`.
2. `WebClient` for WebFlux or streaming.
3. Always set timeouts yourself.

## 1. Calling a payment API with `RestClient`

Before shipping, the order service asks the payment API whether the transaction went through. The thread waits, then gets back a `Payment` object already converted from JSON:

```java
RestClient client = RestClient.builder().baseUrl("https://api.pay.example").build();

Payment payment = client.get()
    .uri("/payments/{id}", id)
    .retrieve()
    .body(Payment.class);
```

If the API answers 4xx or 5xx, this code throws; change that with `.onStatus(...)`.

## 2. `WebClient` fits WebFlux and streaming

`WebClient` doesn't hold a thread while it waits for the response. Choose it when the app runs on WebFlux, reads a stream or calls several APIs in parallel. An MVC app can call `.block()`, but then the thread waits as usual and you have to add the `spring-webflux` library.

## 3. `RestTemplate` is due for removal in Spring 8

Spring Framework 7.1 marks it `@Deprecated`, with removal planned for 8.0. Existing code still runs, but start moving: `RestClient.create(restTemplate)` builds a new client from the configuration you already have.

## Follow-up questions

- **Why set a timeout?** If the other API hangs, your thread waits forever. Set both the connect and the read timeout.
- **What is an HTTP interface?** An interface whose methods carry `@GetExchange`; Spring generates a client that runs on `RestClient` or `WebClient`.
- **Trap:** Picking `WebClient` for an MVC app because it sounds faster. Once you call `.block()`, each request still holds a thread, exactly as with `RestClient`.
