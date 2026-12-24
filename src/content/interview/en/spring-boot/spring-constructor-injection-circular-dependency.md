---
title: "Why prefer constructor injection? How does Spring handle circular dependencies?"
level: mid
access: pro
order: 140
subtopic: ioc-beans
tags: [di, constructor-injection, circular-dependency]
posts: [ioc-va-dependency-injection]
related: [ioc-vs-dependency-injection-spring, spring-multiple-beans-qualifier-primary, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "`A` takes `B` in its constructor and `B` takes `A` in its constructor, on Spring Boot 3. What happens?"
  options:
    - "Startup fails: neither bean can be created first, the cycle is reported"
    - "Spring creates an early proxy to break the cycle and the app runs fine"
    - "The app runs, but one of the two fields is `null`"
    - "It only fails the first time a method of `A` is called"
  answer: 0
  why: "With constructors, each bean needs the other fully built first, so startup fails. Early references only break field/setter cycles, and since Boot 2.6 even those are forbidden by default."
  wrong:
    - "An early reference needs an already constructed object, so it only breaks field/setter cycles. Here neither bean can be built."
    - "Constructor injection never leaves a `null` field: without the dependency, Spring stops instead of creating a half-built bean."
    - "Singleton beans are created at startup, so the cycle shows up there, not at the first call."
---

## Short answer

**Constructor injection** gives `final` fields and an object **valid from creation**. A cycle through constructors means Spring **can't create either bean first** and fails at startup; the right fix is **redesign**.

```mermaid
flowchart TD
  A["OrderService<br/>needs PaymentService"] --> B["PaymentService<br/>needs OrderService"]
  B --> A
  A -->|"at startup"| E["BeanCurrentlyInCreationException"]
  E -->|"fix the design"| F["Split a service<br/>or use events"]
```


**3 points to say:**

1. Constructor: `final`, easy to test.
2. Constructor cycles fail immediately.
3. Fix by extracting a service or using events.

## 1. How do the three injection styles compare?

Like buying a toy: a box with every part from the start (constructor) is reassuring; a box that gets parts added later (setter, field) may end up missing some.

| Style | Pros | Cons |
|---|---|---|
| Constructor | `final`, complete, easy to test | Long when a class does too much |
| Setter | Optional dependencies | Object may be incomplete |
| Field `@Autowired` | Short | Not `final`, hard to test |

## 2. Why do constructor cycles fail?

A needs B built, B needs A built: **neither can go first**, and startup fails with `BeanCurrentlyInCreationException`. Since **Spring Boot 2.6**, cycles are **banned by default** even through fields/setters.

## 3. How do you fix it?

1. **Extract** the shared part into a third service.
2. **Use an event** if B only needs to notify A.
3. **Temporarily**: `@Lazy` on the constructor parameter or `ObjectProvider<A>`.

## Follow-up questions

- **How does `@Lazy` work?** It injects a proxy; the real bean is created on first call.
- **Catch cycles early?** ArchUnit checks dependencies between modules.
- **Trap:** "Spring resolves cycles, so it's fine." Modern Boot blocks them on purpose because they hide bad design.
