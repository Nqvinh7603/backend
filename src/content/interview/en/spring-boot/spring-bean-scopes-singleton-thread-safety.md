---
title: "What bean scopes does Spring have? Is a singleton bean thread-safe?"
level: mid
access: free
order: 160
subtopic: ioc-beans
tags: [bean-scope, singleton, thread-safety]
posts: [ioc-va-dependency-injection]
related: [spring-bean-lifecycle-beanpostprocessor, spring-jdk-dynamic-proxy-vs-cglib]
---

## Short answer

The default is **singleton**: one instance per container. A singleton is **not automatically thread-safe**: Spring only guarantees one instance, while many requests still run on it in parallel. A bean is safe when it is **stateless** (it keeps no request data in fields).

## 1. What scopes does Spring have?

| Scope | Instances | Use for |
|---|---|---|
| `singleton` (default) | One per container | Services, repositories, controllers |
| `prototype` | A new one on every lookup | Objects with short-lived state |
| `request` | One per HTTP request | Request-bound data |
| `session` | One per HTTP session | Shopping cart, user preferences |
| `application` | One per `ServletContext` | Rarely used |

## 2. What does a thread-safety bug in a singleton look like?

The classic bug: storing request data in a **field**.

```java
@Service
class ReportService {
    private Long currentUserId;          // BUG: shared by every thread
    void generate(Long userId) {
        this.currentUserId = userId;     // another thread can overwrite it right here
        // ... user A gets user B's report
    }
}
```

How to fix it:

- **Pass it as a parameter** or a local variable (each thread has its own copy).
- **Shared counters and caches**: `AtomicLong`, `ConcurrentHashMap`.
- **`final` dependencies** injected at startup are safe because they are read-only.

## 3. What's wrong with injecting a prototype into a singleton?

Injection happens **once**, when the singleton is created. The singleton keeps the same prototype instance forever, which defeats "a new one each time".

| How to get a fresh instance | Note |
|---|---|
| `ObjectProvider<T>.getObject()` | Concise, recommended |
| `@Lookup` method | Spring overrides the method with CGLIB |
| Scoped proxy (`proxyMode = TARGET_CLASS`) | Each method call goes through the proxy and fetches the instance for the scope |

`request`/`session` beans injected into a singleton also need a scoped proxy; `@RequestScope` and `@SessionScope` turn it on for you.

## Summary

- The default scope is singleton: one instance per container.
- A singleton is not automatically thread-safe; keep beans stateless.
- Shared state: local variables, immutable objects or concurrent structures.
- A prototype in a singleton is injected only once; use `ObjectProvider`.
- Spring does not call destroy callbacks for prototypes.

## Follow-up questions

- **Is a `ThreadLocal` in a singleton bean OK?** Yes, but you must `remove()` it because thread pools reuse threads; with virtual threads the thread count is huge, so watch memory even more.
- **A real bug example?** `SimpleDateFormat` as a singleton field; replace it with `DateTimeFormatter` (immutable).
- **Do prototypes need manual cleanup?** Yes. Spring doesn't manage prototype destruction, so you must close resources yourself.
- **Which scopes do you use in practice?** Almost every bean is a singleton. `prototype` for short-lived stateful objects such as builders or parsers. `request` only when you really need per-request data (tenant, current user); passing it explicitly as a parameter is usually easier to test.
- **Trap:** "A Spring singleton is the Singleton pattern." The GoF pattern is one instance per ClassLoader; Spring's is one instance per container, per bean name.
