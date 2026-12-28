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

DIP is a principle: business code and infrastructure both depend on an interface the business side owns. DI is a technique: an object receives its dependencies from outside instead of calling `new`.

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

## 1. DIP puts the `OrderRepository` interface on the business side

Look at the `import` lines of `PlaceOrderService`: a class from the JPA package there means business code depends on infrastructure. DIP reverses that with an interface inside the domain:

```java
public interface OrderRepository { void save(Order o); }          // in the domain
class PlaceOrderService {
    private final OrderRepository orders;                          // depends on the interface
    PlaceOrderService(OrderRepository orders) { this.orders = orders; }   // DI
}
class JpaOrderRepository implements OrderRepository { ... }       // infrastructure follows the domain
```

Now `JpaOrderRepository` has to follow the domain's interface. Where the interface lives is what decides it: put it next to the JPA code and the business side still imports from infrastructure, as before.

## 2. Constructor injection is DI, but may not be DIP

An `OrderService` that receives `MySqlOrderDao` through its constructor has DI, because it doesn't call `new` itself. It doesn't have DIP, because it still names a specific MySQL class.

Spring is an IoC container, a tool that creates objects and injects them for you. Without Spring, calling `new PlaceOrderService(repo)` is DI too. Prefer constructor injection with `final` fields: the constructor shows what the class needs, and tests don't have to start Spring.

## 3. Give an interface to beans that call outside systems

A one-to-one `OrderService` and `OrderServiceImpl` pair only adds files. Spring Boot creates CGLIB proxies for plain classes by default and Mockito can mock classes, so the two old technical reasons are gone.

An interface helps where code calls out to a DB, a payment gateway or mail, or where there are several real implementations.

## Follow-up questions

- **How does DIP relate to hexagonal architecture?** It is its foundation: dependencies always point at the domain.
- **Why did everyone create interfaces before?** JDK proxies needed them; CGLIB now covers it.
- **Trap:** Seeing `@Autowired` and concluding the code follows DIP. The annotation only does DI; for DIP, check who owns the interface.
