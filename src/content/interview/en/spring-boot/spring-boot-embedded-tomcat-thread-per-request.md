---
title: "How does the embedded Tomcat in Spring Boot handle requests? How many threads by default?"
level: mid
access: pro
order: 390
subtopic: web-mvc
tags: [tomcat, thread-pool, virtual-threads]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-mvc-dispatcherservlet-request-flow, spring-mvc-vs-webflux-when-to-use]
quiz:
  question: "Tomcat keeps its default 200 threads. All 200 are waiting on an external API that takes 30 seconds. A new `/health` request arrives. What happens?"
  options:
    - "It queues for a free thread and may time out"
    - "It is served at once because `/health` does not call the slow API"
    - "Tomcat creates thread number 201 to handle it"
    - "CPU is at 100%, so the request is rejected"
  answer: 0
  why: "Every request needs a worker thread from start to finish. The whole pool is held while waiting on I/O, so a new request has to queue, even for a very light endpoint."
  wrong:
    - "A light endpoint still needs a worker thread to run, and the pool has none free."
    - "The pool stops at `server.tomcat.threads.max`; Tomcat does not create threads beyond the limit."
    - "Threads waiting on I/O use almost no CPU. The app hangs while CPU stays low."
---

## Short answer

Tomcat hands each request to a worker thread, and that thread stays busy until the response is sent. The default maximum is 200 threads. When none is free, new requests queue.

| Property | Default | Meaning |
|---|---|---|
| `server.tomcat.threads.max` | 200 | Requests handled at the same time |
| `server.tomcat.max-connections` | 8192 | Connections kept open |
| `server.tomcat.accept-count` | 100 | Queue once connections are full |

**3 points to say:**

1. One request holds one thread until it is done.
2. The default is at most 200 worker threads.
3. Slow outbound calls drain the pool.

## 1. Threads waiting on I/O drain the pool while CPU stays low

The payment gateway normally answers in 50 ms; today it takes 30 seconds. Every thread that calls it waits the full 30 seconds, using almost no CPU but still counted as busy.

With 200 threads, the app can now finish only about 200 / 30 ≈ 7 requests per second. Once all 200 are waiting, even `/health` has to queue, although it never calls the gateway.

## 2. Set timeouts before raising `threads.max`

Every outbound call needs a timeout, so the thread returns to the pool after a few seconds instead of waiting indefinitely. Long work such as exporting a report goes to a queue or `@Async`, and the response is sent right away.

Measure before raising `threads.max`. HikariCP has only 10 connections by default, so extra threads often just wait for a connection.

## 3. Virtual threads remove the 200-worker limit

```yaml
spring:
  threads:
    virtual:
      enabled: true   # Boot 3.2+, Java 21+
```

With this on, each request runs on a virtual thread and `threads.max` no longer has any effect. While it waits on I/O, a virtual thread frees the operating system thread for other work. The database connection pool is still a limit.

## Follow-up questions

- **Can you swap Tomcat for Jetty?** Yes: exclude `spring-boot-starter-tomcat` and add `spring-boot-starter-jetty`.
- **Is a controller thread-safe?** A controller is a singleton shared by every thread, so keep request data out of its fields.
- **Trap:** Don't read 200 threads as 200 users. If a request takes 50 ms, one thread serves 20 of them per second, so the same pool carries far more users than that.
