---
title: "How do Spring MVC and WebFlux differ? When should you use WebFlux?"
level: mid
access: pro
order: 410
subtopic: web-mvc
tags: [webflux, spring-mvc, reactive]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-boot-embedded-tomcat-thread-per-request, resttemplate-vs-webclient-vs-restclient]
quiz:
  question: "A team runs a CRUD app on Spring MVC, JPA and PostgreSQL over JDBC, with moderate load. Someone proposes WebFlux to make it faster. Which remark is right?"
  options:
    - "Switch: WebFlux makes every request faster"
    - "Don't: JPA/JDBC is blocking, so WebFlux brings no gain and is harder to debug"
    - "Switch: just change the return types to `Mono`"
    - "Impossible: WebFlux does not support relational databases"
  answer: 1
  why: "WebFlux pays off only when the whole call chain is non-blocking. JPA and JDBC block: calling them on the event loop stalls the whole app. For a moderate CRUD app, Spring MVC is simpler and enough."
  wrong:
    - "WebFlux does not shorten one request; it handles more connections with fewer threads."
    - "Wrapping a blocking call in a `Mono` does not make it non-blocking; a thread is still held."
    - "WebFlux works with relational databases through R2DBC, but the whole data layer has to change."
---

## Short answer

**Spring MVC**: blocking, one thread per request, runs on Tomcat. **WebFlux**: non-blocking, a few event loop threads serve many connections, runs on Netty by default. WebFlux pays off only when the **whole call chain** is non-blocking.

| | Spring MVC | WebFlux |
|---|---|---|
| Model | Thread-per-request | Event loop |
| Return types | Objects, `ResponseEntity` | `Mono`, `Flux` |
| Database access | JDBC, JPA | R2DBC |
| Default server | Tomcat | Netty |

**3 points to say:**

1. MVC is blocking, WebFlux is non-blocking.
2. WebFlux needs every layer to be non-blocking.
3. With JPA/JDBC, stay on MVC.

## 1. How does the code differ?

```java
@GetMapping("/orders/{id}")              // MVC
Order get(@PathVariable Long id) { return repo.findById(id).orElseThrow(); }

@GetMapping("/orders/{id}")              // WebFlux
Mono<Order> get(@PathVariable Long id) { return repo.findById(id); }
```

`Mono` is 0–1 items, `Flux` is 0–N items, both arriving later.

## 2. When is WebFlux worth it?

- Very many long-lived connections: streaming, SSE, an API gateway.
- Mostly waiting on I/O from other services, little computation.

The price: code that is harder to read and stack traces that are harder to debug.

## 3. Why must you never block in WebFlux?

The event loop has only a few threads. One blocking JDBC call holds a thread and every other request slows down.

## Follow-up questions

- **With both starters present, which does Boot pick?** Spring MVC.
- **What do virtual threads change?** MVC on virtual threads handles many requests waiting on I/O with plain blocking code, so there is less reason to move to WebFlux.
- **Trap:** "WebFlux makes requests faster." It does not cut one request's latency; it serves more connections with fewer threads.
