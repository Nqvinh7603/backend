---
title: "Why prefer constructor injection? How does Spring handle circular dependencies?"
level: mid
access: pro
order: 160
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

Constructor injection gives you `final` fields and an object that has all its dependencies from creation. When two beans need each other through constructors, neither can be created first and startup fails. Fix the design to remove the cycle.

```mermaid
flowchart TD
  A["OrderService<br/>needs PaymentService"] --> B["PaymentService<br/>needs OrderService"]
  B --> A
  A -->|"at startup"| E["BeanCurrentlyInCreationException"]
  E -->|"fix the design"| F["Split a service<br/>or use events"]
```

**3 points to say:**

1. Constructor: `final` fields, easy to test.
2. Constructor cycles fail at startup.
3. Fix by extracting a service or using events.

## 1. A constructor forces you to supply every dependency

Write a unit test for an `OrderService` with `@Autowired` fields: `new OrderService()` compiles, then `create()` throws a `NullPointerException` because `paymentService` was never set. With a constructor, the compiler makes you pass a `paymentService`. The field can also be `final`.

So use the constructor by default. Setters suit optional dependencies only. A constructor with seven or eight parameters usually means the class does too much.

## 2. A constructor cycle throws `BeanCurrentlyInCreationException`

`new OrderService(...)` needs a `PaymentService`, and creating a `PaymentService` needs an `OrderService`. Spring detects this at startup and prints the beans in the cycle.

With fields or setters, Spring can `new` the object first and assign dependencies afterwards, so technically it can break the cycle. Since Spring Boot 2.6 that is banned by default too. Turning it back on with `spring.main.allow-circular-references=true` does not help a constructor cycle.

## 3. Extract a service or use an event to remove the cycle

If both sides need the same logic, move it to a third service that both can call. If `PaymentService` only has to report that payment went through, let it publish an event and have `OrderService` listen.

When you can't fix it right now, put `@Lazy` on one constructor parameter or take an `ObjectProvider<OrderService>`. The app starts, but the cycle is still there.

## Follow-up questions

- **How does `@Lazy` work?** Spring injects a proxy, which fetches the real bean from the container only when a method is called.
- **How do you catch cycles early?** ArchUnit has a rule against cycles between packages.
- **Trap:** Switching from the constructor to `@Autowired` fields to silence the error still fails on Boot 2.6 and later, and you lose the `final` fields as well.
