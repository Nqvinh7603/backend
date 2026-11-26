---
title: "Why prefer constructor injection? How does Spring handle circular dependencies?"
level: mid
access: free
order: 30
tags: [di, constructor-injection, circular-dependency]
posts: [ioc-va-dependency-injection]
related: [ioc-vs-dependency-injection-spring, spring-multiple-beans-qualifier-primary, spring-bean-lifecycle-beanpostprocessor]
---

## Short answer

Constructor injection allows `final` fields, guarantees the object is valid as soon as it is created, makes dependencies explicit and lets you test with plain `new` without Spring. With a constructor-based cycle, Spring cannot create either bean first, so startup fails immediately. Since Spring Boot 2.6, circular references are forbidden by default even for field/setter injection; the right fix is to change the design, not to flip the flag back.

## Deep dive

Quick comparison:

| Style | Pros | Cons |
|---|---|---|
| Constructor | `final`, immutable, mandatory dependencies, easy to test | Long constructor when the class does too much (a useful signal) |
| Setter | Optional dependencies | Object can be half-initialised |
| Field `@Autowired` | Short | Not `final`, needs reflection to test, hides dependencies |

With field/setter injection, Spring used to break an A → B → A cycle with its three-level cache: create a raw A instance, put an `ObjectFactory` for A into the "early singleton" cache, and when B needs A it receives that early reference (possibly already wrapped in a proxy). This cannot work for constructors because A does not exist yet while it waits for B.

When you hit `BeanCurrentlyInCreationException`, fix it in this order:

1. Extract the shared logic into a third service that both A and B depend on.
2. Invert the direction with events (`ApplicationEventPublisher`) if B only needs to notify A.
3. As a stopgap, use `@Lazy` on the constructor parameter (injects a lazy proxy) or `ObjectProvider<A>`.

`spring.main.allow-circular-references=true` is acceptable only during a migration, with a plan to remove it.

## Tips & follow-ups

- With a single constructor no `@Autowired` is needed; Lombok's `@RequiredArgsConstructor` keeps it short.
- Follow-up: how `@Lazy` works (injects a proxy, creates the real bean on first call).
- Senior point: a dependency cycle usually signals wrong module boundaries; mention enforcing them with ArchUnit.
- **Common misconception:** "Spring resolves circular dependencies, so it's fine". Modern Spring Boot blocks them on purpose because they hide bad design.
