---
title: "What is the Facade pattern? How does it differ from Adapter, and what happens when it's overused?"
level: junior
access: free
order: 410
subtopic: structural-patterns
tags: [design-pattern, structural, facade]
posts: []
related: [adapter-pattern-vs-facade-decorator, proxy-vs-decorator-pattern, layered-architecture-entity-dto]
quiz:
  question: "`CheckoutFacade.placeOrder()` calls inventory, payment and shipping; over time it also computes discounts and blocks customers in debt. What's wrong?"
  options:
    - "Nothing: a facade is a sensible place to collect business rules"
    - "A facade must translate each service's interface, so it's doing the wrong job"
    - "The facade is becoming a god class; business rules belong in the domain"
    - "A facade may only call one subsystem, so it must be split into three facades"
  answer: 2
  why: "A facade should only orchestrate calls. When business rules pile up there it becomes a god class that is hard to test; translating interfaces is the Adapter's job, not the Facade's."
---

## Short answer

A **Facade** is **one simple entry point** to a whole subsystem: the caller calls one method and the facade calls the classes underneath in the right order. Unlike an **Adapter**, which **converts the interface** of an existing thing, a Facade **creates a new, smaller interface** over many things.

```mermaid
flowchart TD
  C["Controller"] -->|"placeOrder()"| F["CheckoutFacade"]
  F --> I["InventoryService"]
  F --> P["PaymentService"]
  F --> S["ShippingService"]
```

**3 points to say:**

1. A facade **hides the complexity** of many classes behind one method; the caller doesn't need to know the call order.
2. An Adapter **makes things compatible** (one interface to another); a Facade **makes things simple** (many classes, one door).
3. Overused, it becomes a **god facade**: business rules pile in, it bloats and is hard to test; a facade should only **orchestrate**.

## 1. What does a facade look like in code?

```java
public class CheckoutFacade {
    public OrderId placeOrder(Cart cart, PaymentInfo pay) {
        inventory.reserve(cart.items());               // 1. reserve stock
        var charge = payment.charge(cart.total(), pay); // 2. charge
        var order = orders.create(cart, charge);        // 3. create the order
        shipping.schedule(order);                       // 4. schedule shipping
        return order.id();
    }
}
```

The controller only calls `placeOrder`. Changing the order or adding a step is a change in one place. The underlying classes can still be called directly when needed: a facade doesn't forbid it, it's just more convenient.

## 2. How does it differ from Adapter?

| Criterion | Facade | Adapter |
|---|---|---|
| Wraps how many | many classes / a whole subsystem | usually one class (SDK, legacy API) |
| Interface | new, smaller | exactly the interface your code expects |
| Purpose | simplify | make compatible |

For Adapter in detail see [how Adapter differs from Facade and Decorator](/en/interview/oop-design/adapter-pattern-vs-facade-decorator/).

## 3. Real examples in Java?

- **SLF4J** (Simple Logging **Facade** for Java): code calls `log.info(...)` without knowing whether Logback or Log4j2 is underneath.
- Spring's **`JdbcTemplate`**: one `query(...)` call instead of opening a `Connection`, a `PreparedStatement`, iterating the `ResultSet`, closing resources and translating `SQLException` yourself.
- An **application service** in a layered architecture usually acts as the facade for controllers.

## 4. What happens when it's overused?

- **God facade**: a several-thousand-line `OrderFacade` that every controller calls, so every change collides with someone else's.
- **Business rules leak into the facade**: discount calculation and limit checks live in the facade instead of the domain; tests must mock the whole subsystem.
- **Facade over a facade**: an extra layer that only forwards calls and hides nothing.

The fix: split facades by use case (`CheckoutFacade`, `RefundFacade`), push rules down into the domain, and let the facade keep only the call order.

## Follow-up questions

- **Is SLF4J a facade or an adapter?** Both: the API in front is a facade; each binding behind it (e.g. `slf4j-reload4j`) is an adapter to a specific logging library.
- **Does the facade own the transaction?** Usually: `@Transactional` sits on the facade/application service method so the whole use case commits or rolls back together.
- **Facade vs Mediator?** A facade is a one-way door from the outside in; a Mediator coordinates objects talking **to each other**, and they know about the mediator.
- **Trap:** "Once there's a facade you may not call the classes underneath." A facade is a shortcut, not a wall.
