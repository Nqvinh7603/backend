---
title: "How do static and instance members differ, and why is static mutable state dangerous in Spring?"
level: junior
access: free
order: 140
subtopic: oop-basics
tags: [oop, static, spring]
posts: [lap-trinh-huong-doi-tuong]
related: [java-class-object-constructor, singleton-pattern-java-spring]
---

## Short answer

**`static` members belong to the class** (one copy per classloader); **instance members belong to each object**. A static method **has no `this`**, so it can't use instance fields/methods directly. `main` is static because the JVM calls it **before any object exists**. **Static mutable state** is global state shared by every thread and request: prone to **race conditions, data leaking between users, and hard testing**.

## 1. How do they differ in code?

```java
class Counter {
    static int total;            // shared by all objects
    int mine;                    // per object
    static void reset() {
        total = 0;
        mine = 0;                // compile error: no this
        new Counter().mine = 0;  // must go through an object
    }
}
```

## 2. Where does static mutable state break in Spring?

| Problem | Symptom |
|---|---|
| Concurrency | Tomcat serves requests on many threads; concurrent writes to `static Map cache = new HashMap<>()` lose data or loop forever (Java 7 HashMap) |
| Data leaks | storing the "current user" in a static: user A sees user B's data |
| Testing | state survives between tests; reordering them makes them fail; it can't be mocked |
| Lifecycle | Spring can't manage it (no `@PreDestroy`, no profiles); multiple classloaders (hot reload) create multiple copies |

## 3. What do you use instead?

- **A singleton bean with thread-safe state**: `ConcurrentHashMap`, Caffeine.
- **Per-request state**: `@RequestScope`, or pass it as method parameters.
- **External storage**: Redis, the DB.
- **Static only for**: immutable `static final` constants and stateless pure functions (utilities).

## 4. Can static methods be overridden?

No, only **hidden**: the call follows **the declared type**, not the runtime type.

## Summary

- Static: the class's, one copy. Instance: each object's.
- Static methods have no `this`.
- Static mutable state = a global variable: races, leaks, hard tests.
- Static for immutable constants and pure functions.

## Follow-up questions

- **What about a static `ThreadLocal`?** Also hidden state; with thread pools you must `remove()` it or it leaks into the next request.
- **Is one static copy per service instance a problem?** Yes: when scaling out, each pod has its own copy and state diverges.
- **Where do static fields live, and for how long?** In today's HotSpot they sit with the `Class` object on the heap (class metadata is in Metaspace). They live until the **classloader** is collected, not "forever": redeploying on an app server while something still holds the old classloader is a leak.
- **When does a static block run?** Once, when the class is initialized (first use), in declaration order. Don't open DB connections or make network calls there: a failure becomes `ExceptionInInitializerError` and the class stays broken for the life of that JVM.
- **Trap:** "A `static final List` is immutable." `final` only fixes the reference; the list can still be modified; use `List.of`.
