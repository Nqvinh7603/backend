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

Spring MVC holds one thread per request. WebFlux serves many connections with a few event loop threads, and it pays off only when the whole call chain is non-blocking.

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

## 1. What the thread does while the database works

Tomcat has at most 200 threads by default. If 200 requests are all waiting on the database, request 201 has to wait even though the CPU is nearly idle. WebFlux gives the thread back during the wait and continues when the data arrives.

```java
@GetMapping("/orders/{id}")              // MVC
Order get(@PathVariable Long id) { return repo.findById(id).orElseThrow(); }

@GetMapping("/orders/{id}")              // WebFlux
Mono<Order> get(@PathVariable Long id) { return repo.findById(id); }
```

In the MVC version, `findById` holds the thread until the result is there. In the WebFlux version the method returns a `Mono` at once, meaning 0 or 1 item that arrives later. For many items, use `Flux`.

## 2. JDBC calls block the event loop

An 8-core machine usually has just 8 event loop threads. Eight SQL queries taking 2 seconds each over JDBC hold all of them, and every other request stands still for 2 seconds. Wrapping the call in a `Mono` doesn't help, because the thread is still held. Non-blocking access to a relational database means R2DBC, which means rewriting the data layer.

## 3. Pick WebFlux for gateways and long-lived connections

WebFlux suits an API gateway, SSE or streaming: very many connections that stay open, mostly waiting on other services, with little computation. In return, the code is harder to read and stack traces are harder to follow.

A CRUD app on JPA should stay on MVC. If it runs out of threads waiting on I/O, try `spring.threads.virtual.enabled=true` first; you keep writing plain blocking code.

## Follow-up questions

- **With both starters present, which does Boot pick?** Spring MVC.
- **What do virtual threads change?** MVC can handle more requests waiting on I/O, so there is less reason to move to WebFlux.
- **Trap:** Moving to WebFlux to make each request faster will disappoint you. A 2-second query still takes 2 seconds; you just need fewer threads to wait for it.
