---
title: "How does Dependency Inversion differ from Dependency Injection? Does every bean need an interface?"
level: mid
access: pro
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
  wrong:
    - "Injection from outside is only DI. DIP also needs the injected type to be an abstraction, and `MySqlOrderDao` is concrete."
    - "Constructor injection is DI, and it is the recommended form over `@Autowired` on a field."
    - "The container managing beans says nothing about dependency direction: `OrderService` still knows a concrete MySQL class."
---

## Short answer

**DIP is a principle**: business code and infrastructure both **depend on an interface**, and the interface **belongs to the business side**. **DI is a technique**: an object **receives its dependencies from outside** instead of calling `new`.

```mermaid
flowchart TD
  S["PlaceOrderService"] -->|"depends on"| P["OrderRepository interface<br/>owned by business side"]
  J["JpaOrderRepository"] -->|"implements"| P
  C["Spring container"] -->|"injects via constructor"| S
```

**3 points to say:**

1. DIP is a principle, DI a technique.
2. Injecting a concrete class is DI without DIP.
3. Not every bean needs an interface.

## 1. Where is the "inversion"?

Like a power socket: the house defines the socket standard and appliance makers build plugs for it; the house doesn't rewire for each appliance.

```java
public interface OrderRepository { void save(Order o); }          // in the domain
class PlaceOrderService {
    private final OrderRepository orders;                          // depends on the interface
    PlaceOrderService(OrderRepository orders) { this.orders = orders; }   // DI
}
class JpaOrderRepository implements OrderRepository { ... }       // infrastructure follows the domain
```

If `OrderRepository` sits next to the JPA code, the business still depends on infrastructure.

## 2. How do DIP, DI and an IoC container differ?

| Concept | What it is | Example |
|---|---|---|
| DIP | principle: who owns the interface | interface in the domain |
| DI | technique: receive dependencies from outside | constructor injection |
| IoC container | tool that does DI for you | Spring |

Use **constructor injection** with `final` fields: clear dependencies, tests without Spring.

## 3. Does every bean need an interface?

No. Spring Boot uses **CGLIB proxies** for plain classes by default, and Mockito mocks classes.
- **Worth it**: gateways to outside systems (DB, payments, mail), several real implementations.
- **Not needed**: a one-to-one `OrderService` + `OrderServiceImpl` only adds files.

## Follow-up questions

- **How does DIP relate to hexagonal architecture?** It is its foundation: dependencies always point at the domain.
- **Why did everyone create interfaces before?** JDK proxies needed them; CGLIB now covers it.
- **Trap:** "Using `@Autowired` means applying DIP." That's only DI; DIP is about who owns the interface.
