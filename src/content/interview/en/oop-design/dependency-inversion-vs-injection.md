---
title: "How does Dependency Inversion differ from Dependency Injection? Does every bean need an interface?"
level: mid
access: free
order: 250
subtopic: solid
tags: [solid, dip, dependency-injection, spring]
posts: [solid-voi-vi-du-java, kien-truc-layered-hexagonal-clean]
related: [open-closed-principle, hexagonal-ports-and-adapters, solid-principles-overview]
---

## Short answer

**Dependency Inversion** (DIP) is **a design principle**: high-level (business) and low-level (DB, HTTP client) modules **both depend on abstractions**, and **the abstraction belongs to the high-level side**; the dependency direction is inverted relative to the call flow. **Dependency Injection** (DI) is **a technique**: an object **receives its dependencies from outside** (the constructor) instead of `new`ing them. DI helps implement DIP but isn't the same thing: **injecting a concrete `MySqlOrderDao` is DI without DIP**.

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

## Summary

- DIP = a principle; DI = a technique; IoC container = a tool.
- The "inversion" is that the interface belongs to the business side.
- Constructor injection, `final` fields.
- Interfaces for ports and multiple implementations; not for every bean.

## Follow-up questions

- **How does DIP relate to hexagonal/clean architecture?** It's their foundation: the "dependency rule" points inward.
- **Why did Spring once advise "code to an interface"?** JDK proxies needed interfaces; CGLIB now covers that.
- **Trap:** "Using `@Autowired` means applying DIP." That's only DI; DIP depends on who owns the abstraction.
