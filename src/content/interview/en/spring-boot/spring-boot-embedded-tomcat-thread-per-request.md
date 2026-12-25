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

Tomcat uses **one thread per request**: the thread holds the request from start until the response is sent. The default pool has at most **200 threads**. When they are all busy, new requests queue.

| Property | Default | Meaning |
|---|---|---|
| `server.tomcat.threads.max` | 200 | Requests handled at the same time |
| `server.tomcat.max-connections` | 8192 | Connections kept open |
| `server.tomcat.accept-count` | 100 | Queue once connections are full |

**3 points to say:**

1. One request holds one thread until it is done.
2. The default is at most 200 worker threads.
3. Slow calls hold threads and drain the pool.

## 1. Why does the app hang with low CPU?

Like a counter with 200 clerks: if every clerk stands waiting for the warehouse, the next customers queue. A thread **waiting on I/O** (database, another API) is still taken.

## 2. What do you do about it?

- Set a **timeout** on every outbound call.
- Measure before raising `threads.max`: more threads make the database connection pool the bottleneck.
- Long work: move it to a queue or `@Async`.

## 3. How do virtual threads help?

```yaml
spring:
  threads:
    virtual:
      enabled: true   # Boot 3.2+, Java 21+
```

Each request runs on a virtual thread; waiting on I/O no longer holds an operating system thread. The connection pool is still a limit.

## Follow-up questions

- **Can you swap Tomcat for Jetty?** Yes: exclude `spring-boot-starter-tomcat` and add `spring-boot-starter-jetty`.
- **Is a controller thread-safe?** A controller is a singleton shared by every thread; keep no request state in fields.
- **Trap:** "200 threads means 200 users." It means 200 requests in progress at once; fast requests serve far more users.
