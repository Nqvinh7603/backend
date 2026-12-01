---
title: "Why prefer constructor injection? How does Spring handle circular dependencies?"
level: mid
access: free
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
---

## Short answer

**Constructor injection** gives `final` fields, an object that is **valid from the moment it's created**, and tests with plain `new`. With a cycle through constructors Spring **can't create either bean first**; since **Boot 2.6** cycles are **forbidden by default**, and the right fix is the design.

```mermaid
flowchart TD
  A["OrderService<br/>needs PaymentService"] --> B["PaymentService<br/>needs OrderService"]
  B --> A
  A -->|"at startup"| E["BeanCurrentlyInCreationException"]
  E -->|"fix the design"| F["Split a service<br/>or use events"]
```

**3 points to say:**

1. Constructor injection: **`final`**, valid immediately, explicit dependencies, **testable without Spring**.
2. A constructor cycle **fails at startup**; **Boot 2.6+ forbids cycles by default**, even with field/setter injection.
3. Fix it by **splitting a service or using events**; `@Lazy` is only a stopgap.

## 1. How do the three injection styles compare?

| Style | Pros | Cons |
|---|---|---|
| Constructor | `final`, immutable, all dependencies present, easy to test | Grows long when the class does too much (a good signal) |
| Setter | Optional dependencies | Object may be half-initialized |
| Field `@Autowired` | Short | Not `final`, tests need reflection, hides dependencies |

```java
@Service
class OrderService {
    private final PaymentClient client;
    OrderService(PaymentClient client) { this.client = client; }  // single constructor: no @Autowired needed
}
```

## 2. How did Spring break cycles before?

For field/setter injection Spring used a **three-level cache**: create a raw A, put an `ObjectFactory` for A into the "early singleton" cache; when B needs A it gets this early reference (possibly already proxied). That can't work for constructors, because A **doesn't exist yet** while it waits for B.

## 3. How do you fix a `BeanCurrentlyInCreationException`?

1. **Extract** the shared logic into a third service that both A and B depend on.
2. **Invert with an event** (`ApplicationEventPublisher`) if B only needs to notify A.
3. **Temporarily**: `@Lazy` on the constructor parameter (injects a lazy proxy) or `ObjectProvider<A>`.

`spring.main.allow-circular-references=true` is only for migrations, with a plan to remove it.

## Follow-up questions

- **How does `@Lazy` work?** It injects a proxy; the real bean is created on the first call.
- **Shorter constructors?** Lombok `@RequiredArgsConstructor`.
- **Catch cycles early?** Automated architecture checks with ArchUnit; a cycle usually means a wrong module boundary.
- **Trap:** "Spring resolves circular dependencies, so they're fine." Modern Spring Boot blocks them on purpose because they hide bad design.
