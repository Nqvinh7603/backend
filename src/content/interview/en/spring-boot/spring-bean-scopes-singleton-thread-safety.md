---
title: "What bean scopes does Spring have? Is a singleton bean thread-safe?"
level: mid
access: pro
order: 190
subtopic: ioc-beans
tags: [bean-scope, singleton, thread-safety]
posts: [ioc-va-dependency-injection]
related: [spring-bean-lifecycle-beanpostprocessor, spring-jdk-dynamic-proxy-vs-cglib]
quiz:
  question: "A singleton `@Service` keeps `private User currentUser`, set at the start of every request. What happens under concurrent requests?"
  options:
    - "Nothing: Spring creates a separate instance per request"
    - "Requests overwrite each other's field: one shared instance, so a race condition"
    - "Spring synchronizes every method of a singleton bean, so it is only slower"
    - "Startup fails because singleton beans may not have fields"
  answer: 1
  why: "A singleton is one instance shared by every thread, and Spring adds no locking. Request state belongs in parameters or local variables."
  wrong:
    - "One instance per request needs the `request` scope. The default is singleton: one object for all requests."
    - "Spring adds no `synchronized` or lock to a bean. Threads run at the same time on the same object."
    - "A singleton can have fields, such as injected dependencies. Only fields that change per request are dangerous."
---

## Short answer

The default scope is **singleton**: one object for the whole container. A singleton is **not thread-safe by itself**: many requests run on the same object at once, so the bean must **hold no state** (stateless).

```mermaid
flowchart TD
  A["Request A"] --> S["OrderService singleton<br/>one instance"]
  B["Request B"] --> S
  S -->|"field holds request state"| X["Race condition"]
  S -->|"stateless, local variables"| Y["Safe"]
```


**3 points to say:**

1. Singleton is one object, not thread-safe.
2. Request data travels through parameters.
3. Prototype in a singleton: use `ObjectProvider`.

## 1. What does the bug look like?

Like one shared notebook for the whole office: everyone overwrites the same page and the information gets mixed up.

```java
@Service class ReportService {
    private Long currentUserId;          // BUG: shared by every thread
    void generate(Long userId) {
        this.currentUserId = userId;     // another thread overwrites it right here
    }
}
```

**Fix**: pass it as a **parameter** or local variable; for shared state use `AtomicLong`, `ConcurrentHashMap`.

## 2. Which scopes does Spring have?

| Scope | Number of objects |
|---|---|
| `singleton` (default) | One per container |
| `prototype` | A new one per lookup |
| `request` / `session` | One per request / session |

## 3. What's wrong with injecting a prototype into a singleton?

Injection happens **only once**, so the singleton keeps one prototype object forever. For a fresh one each time, use **`ObjectProvider<T>.getObject()`**.

## Follow-up questions

- **`ThreadLocal` in a singleton?** Fine, but call `remove()` because threads are reused.
- **A real bug example?** `SimpleDateFormat` as a field; use `DateTimeFormatter` instead.
- **Trap:** "Spring's singleton is the Singleton pattern." Spring means one per container, not one per ClassLoader.
