---
title: "How do you write a thread-safe singleton, how can it be broken, and how does Spring's singleton differ?"
level: mid
access: pro
order: 320
subtopic: creational-patterns
tags: [singleton, creational-pattern, spring, concurrency]
posts: [tao-object-static-factory-builder-singleton, enum-trong-database-va-api]
related: [static-factory-vs-builder, java-static-vs-instance-members, java-clone-finalize-serialization, spring-bean-scopes-singleton-thread-safety]
quiz:
  question: "Which singleton style resists both reflection and a second instance via deserialization, with no extra code?"
  options:
    - "Double-checked locking with a `volatile` field"
    - "An enum singleton (`enum Config { INSTANCE }`)"
    - "A lazy holder class with a `static final` field"
    - "Marking the class as a Spring `@Component`"
  answer: 1
  why: "The JVM guarantees an enum resists reflection and serialization. Holder and double-checked locking are thread-safe but can still be broken those two ways; a Spring singleton is just one bean per container."
  wrong:
    - "`volatile` only covers thread safety. Reflection can still call the private constructor, and deserialization still makes a new copy."
    - "The holder gives lazy, thread-safe init, but blocking reflection and deserialization still takes extra code such as `readResolve`."
    - "Spring only guarantees one bean per container; anyone can still `new` the class or start another container."
---

## Short answer

Three thread-safe ways: **enum** (safest), **holder class**, **double-checked locking** with **`volatile`**. **Spring's singleton** is **one bean per container**, not one instance per JVM.

```mermaid
flowchart TD
  G["getInstance"] --> C1["instance null?"]
  C1 -->|"No"| R["Return instance"]
  C1 -->|"Yes"| L["Enter synchronized"]
  L --> C2["Check again: still null?"]
  C2 -->|"Yes"| N["new, assign volatile field"]
  C2 -->|"No"| R
  N --> R
```

**3 points to say:**

1. An enum resists reflection and serialization.
2. Double-checked locking needs `volatile`.
3. Spring does not make your bean thread-safe.

## 1. What is a singleton?

Like a head of state: one per country, reached through one known address. The constructor is `private` so nobody can `new` another. Use it for expensive or must-share things: configuration, an id generator, a connection pool.

`if (instance == null) instance = new X()` is **not thread-safe**: two threads both see `null` and create two copies.

## 2. Three thread-safe ways?

```java
public enum IdGenerator { INSTANCE; public long next() { ... } }   // 1. enum
private static class Holder { static final Config I = new Config(); }   // 2. holder: the JVM locks
private static volatile Registry instance;   // 3. DCL: without volatile another thread
// may see a half-constructed object
```

## 3. How is a singleton broken?

| Attack | Defence |
|---|---|
| Reflection calling the `private` constructor | throw if an instance exists; the JVM forbids it for enums |
| Serialize then deserialize | `readResolve()` returns the existing one; enums handle it |
| Several classloaders | hard to stop; one copy per classloader |

## 4. How does Spring's singleton differ?

One bean per definition in each `ApplicationContext`: declare two beans of the same class and you get two. Beans are injected through constructors, so tests swap in mocks easily. They are shared across threads, so keep them stateless; see [Bean scopes and whether singletons are thread-safe](https://steelreed.com/en/interview/spring-boot/spring-bean-scopes-singleton-thread-safety/).

## Follow-up questions

- **Should you write singletons in a Spring app?** Rarely; let the container manage it.
- **Why are singletons criticised?** They are globals: hidden coupling, hard to test.
- **Trap:** "Spring singletons are thread-safe." Spring guarantees one copy; thread-safety is your job.
