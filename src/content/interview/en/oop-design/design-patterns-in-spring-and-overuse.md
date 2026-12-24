---
title: "Which design patterns do Spring and the JDK use? When does using a pattern become over-engineering?"
level: senior
access: pro_only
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
  wrong:
    - "A factory does not make code Open/Closed by itself; with one implementation it is just a layer nobody needs."
    - "Abstract Factory is for a family of related products. Here there is a single class, so it is even more excess."
    - "Spring can proxy a concrete class with CGLIB, so no interface is needed just for `@Transactional` or AOP."
---

## Short answer

Spring is full of patterns: Singleton (beans), Factory (`BeanFactory`), Proxy (`@Transactional`), Template Method (`JdbcTemplate`), Observer (events). A pattern is **vocabulary for naming a solution**, used when **the problem already exists**.

```mermaid
flowchart TD
  P["About to add a pattern"] --> Q{"Is there a real<br/>second use case?"}
  Q -->|"Not yet"| S["Write it plainly"]
  Q -->|"Yes, third repeat"| R["Extract an abstraction"]
  S -->|"when it repeats"| R
```

**3 points to say:**

1. Tie each pattern to a concrete Spring class.
2. No abstraction before a second use case.
3. Extract on the third repeat.

## 1. Which patterns do Spring and the JDK use?

| Pattern | Where |
|---|---|
| Proxy | `@Transactional`, `@Cacheable`, `@Async` |
| Template Method | `JdbcTemplate`, `HttpServlet.service` |
| Observer | `ApplicationEventPublisher` + `@EventListener` |
| Chain | Servlet filters, `SecurityFilterChain` |
| Decorator | `new BufferedInputStream(new FileInputStream(f))` |
| Builder | `RestClient.builder()`, `UriComponentsBuilder` |

## 2. What are the signs of over-engineering?

Like buying a 100-piece tool kit to turn one screw.
- An interface with **one implementation forever**.
- **A factory of factories**, an `XxxManager` that only forwards calls.
- Five files to open before you reach the real logic.

Exception: interfaces at **boundaries** (gateways to outside systems), because changing them later is expensive.

## 3. What do you say in the interview?

> "Shipping fees had three carriers and a growing `if/else`, so I extracted a Strategy. A service with one way of working stays a concrete class; I extract an interface when a second use case appears."

Tell **the problem first, the pattern second**; a wrong abstraction costs more than duplicated code.

## Follow-up questions

- **Spring singleton vs GoF?** One instance per container, `new` is not blocked; see [Thread-safe singletons and Spring's singleton](https://steelreed.com/en/interview/oop-design/singleton-pattern-java-spring/).
- **Is `RestTemplate` still used?** Deprecated since Spring Framework 7.1, for removal in 8.0; new code uses `RestClient`.
- **Trap:** "Knowing many patterns means good design." Interviewers score **when you don't use them**.
