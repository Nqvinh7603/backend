---
title: "How do static and instance members differ, and why is static mutable state dangerous in Spring?"
level: junior
access: free
order: 140
subtopic: oop-basics
tags: [oop, static, spring]
posts: [lap-trinh-huong-doi-tuong]
related: [java-class-object-constructor, singleton-pattern-java-spring]
quiz:
  question: "A `@Service` keeps `static Map<String, Cart> carts` to store user carts. What is the main risk?"
  options:
    - "None, because Spring beans are singletons anyway"
    - "Compile error, because Spring beans cannot have static fields"
    - "Each request gets its own `carts`, so data is lost"
    - "Shared global state: race conditions and data leaking between users"
  answer: 3
  why: "Static mutable state is a global that every thread sees: race conditions, data leaking between users, hard to test. Being a singleton does not make it safe; Spring does not handle thread safety for you."
---

## Short answer

A **`static` member belongs to the class** (one copy per classloader); an **instance member belongs to each object**. A static method **has no `this`**; `main` is static because the JVM calls it **before any object exists**.

```mermaid
flowchart TD
  C["Class: static field<br/>exactly one copy"] --> O1["Object 1:<br/>own instance fields"]
  C --> O2["Object 2:<br/>own instance fields"]
  T["All threads, requests"] -->|"share"| C
```

**3 points to say:**

1. **Static belongs to the class**, **instance to each object**; a static method **has no `this`**, so it can't call instance members directly.
2. `main` is static because the JVM calls it **before any object exists**.
3. **Static mutable state** = a global variable: **race conditions, data leaking between users, hard to test**; use static only for immutable constants and pure functions.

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

## Follow-up questions

- **What about a static `ThreadLocal`?** Also hidden state; with thread pools you must `remove()` it or it leaks into the next request.
- **Is one static copy per service instance a problem?** Yes: when scaling out, each pod has its own copy and state diverges.
- **Where do static fields live, and for how long?** In today's HotSpot they sit with the `Class` object on the heap (class metadata is in Metaspace). They live until the **classloader** is collected, not "forever": redeploying on an app server while something still holds the old classloader is a leak.
- **When does a static block run?** Once, when the class is initialized (first use), in declaration order. Don't open DB connections or make network calls there: a failure becomes `ExceptionInInitializerError` and the class stays broken for the life of that JVM.
- **Trap:** "A `static final List` is immutable." `final` only fixes the reference; the list can still be modified; use `List.of`.
