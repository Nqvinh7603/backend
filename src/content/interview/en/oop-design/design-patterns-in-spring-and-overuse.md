---
title: "Which design patterns do Spring and the JDK use? When does using a pattern become over-engineering?"
level: senior
access: pro
order: 570
subtopic: behavioral-patterns
tags: [design-patterns, spring, over-engineering, trade-off]
posts: []
related: [proxy-vs-decorator-pattern, avoid-overengineering-ddd-clean, singleton-pattern-java-spring]
quiz:
  question: "A colleague proposes `PaymentServiceFactoryProvider` for a `PaymentService` with exactly one implementation, \"so it's easy to extend later\". Best response?"
  options:
    - "Agree, because a factory always keeps code Open/Closed"
    - "Not yet: write the concrete class, extract an abstraction at the real second use case"
    - "Agree, but make it an Abstract Factory to be more GoF-correct"
    - "Drop the factory but require an interface, since Spring needs one to proxy"
  answer: 1
  why: "An abstraction before the second use case is guessing the future; extracting an interface later is cheap with an IDE. Spring can proxy classes via CGLIB, so you don't need an interface just for AOP."
---

## Short answer

Spring is a **running collection of patterns**: Singleton (beans), Factory (`BeanFactory`), Proxy (AOP, `@Transactional`), Template Method (`JdbcTemplate`), Observer (events)… But patterns are **vocabulary for naming a solution**, not a goal: use one when **the problem has shown up**, not "for later".

```mermaid
flowchart TD
  P["About to add a pattern"] --> Q{"Is there a real<br/>second use case?"}
  Q -->|"Not yet"| S["Write it plainly"]
  Q -->|"Yes, third repeat"| R["Extract an abstraction"]
  S -->|"when it repeats"| R
```

**3 points to say:**

1. Name patterns **tied to concrete Spring/JDK classes**: Proxy ↔ `@Transactional`, Template ↔ `JdbcTemplate`, Decorator ↔ `BufferedInputStream`.
2. Signs of over-engineering: **an interface with one implementation forever**, **a factory of factories**, **a pattern before the second use case**.
3. **Rule of three**: abstract on the third repeat; keep it simple now, refactor when needed, backed by tests.

## 1. Which patterns do Spring and the JDK use?

| Pattern | Where |
|---|---|
| Singleton | the default bean scope (one instance per container, not `static`) |
| Factory | `BeanFactory`, `FactoryBean<T>`; JDK `List.of`, `Calendar.getInstance` |
| Proxy | AOP: `@Transactional`, `@Cacheable`, `@Async` (JDK dynamic proxy / CGLIB) |
| Template Method | `JdbcTemplate`, `RestTemplate`, `AbstractController`, `HttpServlet.service` |
| Observer | `ApplicationEventPublisher` + `@EventListener` |
| Strategy | injected `List`/`Map` of beans, `Comparator`, `HandlerMethodArgumentResolver` |
| Adapter | `HandlerAdapter`: `DispatcherServlet` calls every kind of handler through one interface |
| Chain | Servlet filters, `SecurityFilterChain`, `HandlerInterceptor` |
| Builder | `UriComponentsBuilder`, `RestClient.builder()`, Lombok `@Builder`, `HttpRequest.newBuilder()` |
| Decorator | `new BufferedInputStream(new FileInputStream(f))`, `Collections.unmodifiableList` |

Proxy and Decorator differ in intent; see [Proxy vs Decorator](/en/interview/oop-design/proxy-vs-decorator-pattern/).

## 2. What are the signs of over-engineering?

- **An interface with exactly one implementation and no reason for a second**: Spring can proxy classes (CGLIB), Mockito can mock classes.
- **A factory of factories**, `XxxManager`/`XxxProvider` classes that only forward calls.
- **The pattern comes before the problem**: Strategy for a single algorithm, Observer for a single listener.
- Opening a feature means jumping through 5 files to reach the real logic.

A reasonable exception: interfaces at **boundaries** (ports to external systems, other modules), because changing them later is expensive.

## 3. What does the rule of three mean?

- First time: write it plainly. Second time: accept the duplication, leave a note. Third time: **now the common part is clear**, extract the abstraction.
- A wrong abstraction costs more than duplicated code: every new use case has to bend to fit it.
- The condition for deferring safely: **tests exist**, so refactoring later is cheap.

## 4. What do you say in the interview?

> "I use patterns as vocabulary. For example, shipping fees for three carriers had a growing `if/else`, so I extracted a Strategy with a registry; but a service with only one way of working stays a concrete class, and I extract an interface when the second use case arrives."

Always tell **the problem first, then the pattern**, along with the cost.

## Follow-up questions

- **How is Spring's singleton different from GoF's?** One instance **per container**, it doesn't block `new`; details in [Thread-safe singletons and Spring's singleton](/en/interview/oop-design/singleton-pattern-java-spring/).
- **Is `RestTemplate` still used?** It's in maintenance mode; new code uses `RestClient` (synchronous) or `WebClient`.
- **Which pattern does the JDK use most?** Iterator (every collection), Decorator (IO), static factory methods.
- **Trap:** "Knowing many patterns = good design." A senior interviewer grades **when you don't use them**.
