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

The default scope is singleton: one object for the whole container. Many requests share that object, so don't keep a request's data in its fields.

```mermaid
flowchart TD
  A["Request A"] --> S["OrderService singleton<br/>one instance"]
  B["Request B"] --> S
  S -->|"field holds request state"| X["Race condition"]
  S -->|"stateless, local variables"| Y["Safe"]
```

**3 points to say:**

1. Singleton is one object, not thread-safe by itself.
2. Request data travels through parameters.
3. Prototype in a singleton: use `ObjectProvider`.

## 1. Another request overwrites a field in the singleton

User 1 downloads a report and gets user 2's. The bug only shows when two requests run at the same time:

```java
@Service class ReportService {
    private Long currentUserId;          // BUG: shared by every thread
    void generate(Long userId) {
        this.currentUserId = userId;     // another thread overwrites it right here
    }
}
```

Thread A sets 1, thread B sets 2, then A reads the field back and sees 2. Spring adds no locking to a bean. Drop the field and pass `userId` as a parameter, because parameters belong to one thread.

Fields that hold injected dependencies are safe, since they don't change after startup. For a shared counter or map, use `AtomicLong` or `ConcurrentHashMap`.

## 2. The scopes and how many objects each creates

| Scope | Number of objects |
|---|---|
| `singleton` (default) | One per container |
| `prototype` | A new one per lookup |
| `request` / `session` | One per request / session |

## 3. A prototype injected into a singleton is created once

Spring injects exactly once, when it creates the singleton, so the singleton keeps the same prototype object forever. To get a new object each time, inject `ObjectProvider<T>` and call `getObject()`.

## Follow-up questions

- **`ThreadLocal` in a singleton?** Fine, but call `remove()` because threads are reused.
- **Which JDK class often causes this bug?** `SimpleDateFormat` as a field; use `DateTimeFormatter` instead.
- **Trap:** Equating it with the Singleton pattern. Spring keeps one object per bean in a container; declare two `@Bean` methods of the same class and you have two objects.
