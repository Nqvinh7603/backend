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

Spring uses many patterns: beans are Singletons, `BeanFactory` is a Factory, `@Transactional` is a Proxy, `JdbcTemplate` is a Template Method. Add a pattern only once the problem exists.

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
3. Merge repeated code on the third repeat.

## 1. Design patterns built into Spring and the JDK

Set a breakpoint inside a `@Transactional` method and you'll see `TransactionInterceptor` running before your code, on a bean whose class name ends in `$$SpringCGLIB$$0`. Spring wrapped the bean in a proxy that opens and closes the transaction. You can point at the other patterns just as precisely:

| Pattern | Where |
|---|---|
| Proxy | `@Transactional`, `@Cacheable`, `@Async` |
| Template Method | `JdbcTemplate`, `HttpServlet.service` |
| Observer | `ApplicationEventPublisher` + `@EventListener` |
| Chain | Servlet filters, `SecurityFilterChain` |
| Decorator | `new BufferedInputStream(new FileInputStream(f))` |
| Builder | `RestClient.builder()`, `UriComponentsBuilder` |

## 2. A needless factory for a single implementation

To find the line that charges the card, you open `PaymentServiceFactoryProvider`, then the factory, then the interface, then a `PaymentManager` that only forwards calls, and finally the class that does the work. All of it serves a single implementation.

Write the concrete class. When a second way of working turns up, the IDE extracts the interface for you at almost no cost. Spring doesn't need an interface to build a proxy either, since CGLIB can wrap a class. Calls to outside systems are the exception: give those an interface early, because changing them later is expensive.

## 3. How to present design patterns in an interview

State the problem first and name the pattern after it:

> "Shipping fees had three carriers and a growing `if/else`, so I extracted a Strategy. A service with one way of working stays a concrete class."

## Follow-up questions

- **Spring singleton vs GoF?** One instance per container, `new` is not blocked; see [Thread-safe singletons and Spring's singleton](https://steelreed.com/en/interview/oop-design/singleton-pattern-java-spring/).
- **Is `RestTemplate` still used?** Deprecated since Spring Framework 7.1, for removal in 8.0; new code uses `RestClient`.
- **Trap:** Reciting ten patterns without saying when you'd skip them can cost you the senior mark. Have one example ready where you chose the plain version.
