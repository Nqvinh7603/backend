---
title: "What bean scopes does Spring have? Is a singleton bean thread-safe?"
level: mid
access: free
order: 50
tags: [bean-scope, singleton, thread-safety]
posts: [ioc-va-dependency-injection]
related: [spring-bean-lifecycle-beanpostprocessor, spring-jdk-dynamic-proxy-vs-cglib]
---

## Short answer

The default scope is `singleton` (one instance per container); there is also `prototype` (a new instance on every lookup) and the web scopes `request`, `session` and `application`. A singleton is not automatically thread-safe: Spring only guarantees one instance, while many requests run on it concurrently. A bean is safe when it is stateless; if it needs state, use local variables, immutable objects or concurrent structures.

## Deep dive

The classic bug is storing request data in a field:

```java
@Service
class ReportService {
    private Long currentUserId;          // BUG: shared by all threads
    void generate(Long userId) {
        this.currentUserId = userId;     // another thread may overwrite it here
        // ...
    }
}
```

Under load, user A may receive user B's report. Fix: pass it as a parameter, or for counters use `AtomicLong`/`ConcurrentHashMap`. `final` dependencies injected at startup are safe because they are read-only.

The second trap: injecting a `prototype` bean into a singleton. Injection happens only once when the singleton is created, so the singleton holds the same prototype instance forever and the "new one each time" meaning is lost. Options:

| Option | Note |
|---|---|
| `ObjectProvider<T>.getObject()` | Concise, recommended |
| `@Lookup` method | Spring overrides the method via CGLIB |
| Scoped proxy (`proxyMode = TARGET_CLASS`) | Every method call goes through the proxy and fetches the scoped instance |

`request`/`session` beans injected into singletons also need a scoped proxy; Spring Boot's `@RequestScope` already does this. Note that Spring does not call destroy callbacks on prototype beans.

## Tips & follow-ups

- Follow-up: is a `ThreadLocal` in a singleton OK? Yes, but you must `remove()` it because pools reuse threads (and be careful with virtual threads).
- Scoring point: a `SimpleDateFormat` field in a singleton is a real bug; use the immutable `DateTimeFormatter`.
- Prototypes are not destroyed by Spring, so you must close their resources yourself.
- **Common misconception:** "a Spring singleton is the Singleton pattern". The GoF pattern is one instance per ClassLoader; a Spring singleton is one instance per container per bean name.
