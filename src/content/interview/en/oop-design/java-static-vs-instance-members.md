---
title: "How do static and instance members differ, and why is static mutable state dangerous in Spring?"
level: junior
access: free
order: 30
tags: [oop, static, spring]
posts: [lap-trinh-huong-doi-tuong]
related: [java-class-object-constructor, singleton-pattern-java-spring]
---

## Short answer

A `static` member belongs to the class (one copy per classloader); an instance member belongs to each object. A static method has no `this`, so it cannot directly call instance methods or fields; it needs an object. `main` is static because the JVM must call it before any object exists. Static mutable state is global state shared by every thread and request, so it causes race conditions, data leaking between users, and painful tests.

## Deep dive

```java
class Counter {
    static int total;      // shared by all objects
    int mine;              // per object
    static void reset() {
        total = 0;
        // mine = 0;       // error: no this
        new Counter().mine = 0; // needs an object
    }
}
```

### Problems with static mutable state in a Spring app
- **Concurrency**: Tomcat serves requests on many threads; a `static Map cache = new HashMap<>()` written concurrently loses data (or loops forever on Java 7's HashMap).
- **Data leaks**: storing "the current user" in a static field lets user A see user B's data.
- **Testing**: state survives across tests, so tests fail depending on order; you cannot mock or replace it.
- **Lifecycle**: Spring cannot manage it (no `@PreDestroy`, no profile-specific config), and multiple classloaders (hot reload) create multiple copies.

Replace it with: a singleton bean holding thread-safe state (`ConcurrentHashMap`, Caffeine), request-scoped state (`@RequestScope`, method parameters), or external storage (Redis, DB). Keep static for constants (immutable `static final`) and stateless pure functions (utilities).

## Tips & follow-ups

- Static methods are not overridden, only hidden: the call is resolved by declared type, not runtime type.
- A static `ThreadLocal` is hidden state too; with thread pools you must `remove()` it or it leaks into the next request.
- Senior framing: "static is a global variable with good manners" — hard to inject, hard to test, and each instance has its own copy when you scale horizontally.
- **Common misconception:** "A `static final List` is immutable." `final` only fixes the reference; the list can still change. Use `List.of`.
