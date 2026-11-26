---
title: "How does Dependency Inversion differ from Dependency Injection? Does every bean need an interface?"
level: mid
access: free
order: 140
tags: [solid, dip, dependency-injection, spring]
posts: [solid-voi-vi-du-java, kien-truc-layered-hexagonal-clean]
related: [open-closed-principle, hexagonal-ports-and-adapters, solid-principles-overview]
---

## Short answer

Dependency Inversion is a design principle: high-level modules (business logic) and low-level ones (DB, HTTP clients) both depend on abstractions, and the abstraction belongs to the high-level side — the dependency arrow points against the call flow. Dependency Injection is a technique: an object receives its dependencies from outside (via the constructor) instead of `new`-ing them. DI helps implement DIP but isn't the same: injecting a concrete `MySqlOrderDao` is DI without DIP.

## Deep dive

```java
// domain/application owns the interface
public interface OrderRepository { Optional<Order> findById(OrderId id); void save(Order o); }

@Service
class PlaceOrderService {
    private final OrderRepository orders;          // depends on abstraction
    PlaceOrderService(OrderRepository orders) { this.orders = orders; } // DI
}

// infrastructure implements it, depending back on the domain
@Repository
class JpaOrderRepository implements OrderRepository { ... }
```

The "inversion" is about **where the interface lives**: if `OrderRepository` sits in a persistence package next to JPA, business code still depends on infrastructure. Put it in the domain and infrastructure depends on the domain.

### "Code to an interface" in Spring — is it required?
Historically: JDK dynamic proxies for `@Transactional` needed interfaces, and mocking was easier. Today Spring Boot defaults to CGLIB subclass proxies and Mockito mocks plain classes, so interfaces are **no longer required**.

Have an interface when: it's a port to an external system (DB, payments, mail), there are several real implementations (strategies), or it sits on a module/library boundary. Skip it when: an internal service has one implementation and no reason to swap — a one-to-one `OrderService` + `OrderServiceImpl` only adds files and navigation noise.

## Tips & follow-ups

- Separate three ideas: DIP (principle), DI (technique), IoC container (a tool like Spring doing DI for you).
- Constructor injection beats field injection: explicit dependencies, `final` fields, tests without Spring.
- Senior angle: DIP underpins hexagonal/clean architecture — the "dependency rule" points inward.
- **Common misconception:** "Using `@Autowired` means I apply DIP." That's just DI; DIP is about who owns the abstraction.
