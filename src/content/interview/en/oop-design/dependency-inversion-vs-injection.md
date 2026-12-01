---
title: "How does Dependency Inversion differ from Dependency Injection? Does every bean need an interface?"
level: mid
access: free
order: 250
subtopic: solid
tags: [solid, dip, dependency-injection, spring]
posts: [solid-voi-vi-du-java, kien-truc-layered-hexagonal-clean]
related: [open-closed-principle, hexagonal-ports-and-adapters, solid-principles-overview]
quiz:
  question: "`OrderService` receives `MySqlOrderDao` (a concrete class) via its constructor. Which statement is right?"
  options:
    - "It follows DIP, because the dependency is injected from outside"
    - "It violates DI, because it does not use `@Autowired` on a field"
    - "It follows DIP, because the Spring container manages both beans"
    - "DI without DIP: business code depends on a concrete infrastructure class"
  answer: 3
  why: "DI is the technique of injecting dependencies; DIP requires business code to depend on an abstraction it owns. Injecting `MySqlOrderDao` directly is DI without DIP."
---

## Short answer

**DIP is a principle**: both business code and infrastructure **depend on an abstraction**, and the abstraction **belongs to the business side**. **DI is a technique**: an object **receives its dependencies from outside** (constructor) instead of calling `new` itself.

```mermaid
flowchart TD
  S["PlaceOrderService"] -->|"depends on"| P["OrderRepository interface<br/>owned by business side"]
  J["JpaOrderRepository"] -->|"implements"| P
  C["Spring container"] -->|"injects via constructor"| S
```

**3 points to say:**

1. **DIP = principle**, **DI = technique**, **IoC container = tool**; DI helps implement DIP but is not the same thing.
2. The "inversion" is that **the interface belongs to the business side**; injecting `MySqlOrderDao` directly is **DI without DIP**.
3. **Constructor injection**, `final` fields; interfaces for **ports** and places with several implementations, not for every bean.

## 1. What does DIP look like in code?

```java
// the domain/application owns the interface
public interface OrderRepository { Optional<Order> findById(OrderId id); void save(Order o); }

@Service
class PlaceOrderService {
    private final OrderRepository orders;                                  // depends on an abstraction
    PlaceOrderService(OrderRepository orders) { this.orders = orders; }   // DI
}

// infrastructure implements it, depending back on the domain
@Repository
class JpaOrderRepository implements OrderRepository { ... }
```

## 2. Where exactly is the "inversion"?

In **where the interface lives**:
- If `OrderRepository` sits in a persistence package next to JPA, business code **still depends** on infrastructure.
- Put it in the domain, and **infrastructure depends on the domain** instead.

## 3. How do DIP, DI and an IoC container differ?

| Concept | What it is | Example |
|---|---|---|
| DIP | a principle: who owns the abstraction | the interface in the domain |
| DI | a technique: receiving dependencies from outside | constructor injection |
| IoC container | a tool that does DI for you | Spring |

**Constructor injection** beats field injection: explicit dependencies, `final` fields, tests without Spring.

## 4. Does every bean need an interface?

No. Historically, JDK dynamic proxies for `@Transactional` needed interfaces, and mocking was easier. Today Spring Boot defaults to **CGLIB proxies**, and Mockito mocks plain classes.

- **Do use interfaces**: ports to external systems (DB, payment, mail), several real implementations (strategy), module/library boundaries.
- **Don't need them**: internal services with one implementation and no reason to swap; a one-to-one `OrderService` + `OrderServiceImpl` only adds files and navigation noise.

## Follow-up questions

- **How does DIP relate to hexagonal/clean architecture?** It's their foundation: the "dependency rule" points inward.
- **Why did Spring once advise "code to an interface"?** JDK proxies needed interfaces; CGLIB now covers that.
- **Trap:** "Using `@Autowired` means applying DIP." That's only DI; DIP depends on who owns the abstraction.
