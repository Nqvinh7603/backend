---
title: "What is the Facade pattern? How does it differ from Adapter, and what happens when it's overused?"
level: junior
access: pro
order: 410
subtopic: structural-patterns
tier: extended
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
  wrong:
    - "A facade should only coordinate calls. Rules piled into it are hard to test and cannot be reused by other flows."
    - "Translating interfaces is the Adapter's job. A facade just gives several classes one simple entry point."
    - "A facade exists to call several subsystems behind one entry point; calling three services is its job."
---

## Short answer

A **Facade** is **one simple entry point** for a group of classes: you call one method and it calls the classes below in the right order. **Adapter changes an interface**; **Facade creates a simpler one**.

```mermaid
flowchart TD
  C["Controller"] -->|"placeOrder()"| F["CheckoutFacade"]
  F --> I["InventoryService"]
  F --> P["PaymentService"]
  F --> S["ShippingService"]
```

**3 points to say:**

1. A facade hides the order of many calls.
2. Adapter makes things compatible, Facade makes them simple.
3. A facade coordinates; it holds no rules.

## 1. What does a facade look like?

Like a hotel front desk: you just say "check me in" and the desk handles the room, key card and luggage.

```java
public OrderId placeOrder(Cart cart, PaymentInfo pay) {
    inventory.reserve(cart.items());                 // 1. hold stock
    var charge = payment.charge(cart.total(), pay);  // 2. take payment
    var order = orders.create(cart, charge);         // 3. create the order
    shipping.schedule(order);                        // 4. book shipping
    return order.id();
}
```

## 2. Real examples in Java?

- **SLF4J**: code calls `log.info(...)` without knowing whether Logback or Log4j2 is underneath.
- **`JdbcTemplate`**: one `query(...)` call instead of opening the connection, walking the `ResultSet`, closing resources.
- An **application service** often acts as the facade for controllers.

## 3. What happens when it's overused?

- **God facade**: an `OrderFacade` of thousands of lines that everyone edits and collides on.
- **Business rules leak in** (discounts, blocking indebted customers): hard to test, you mock the whole system.
- **A facade wrapping a facade** just to forward calls.

Fix: split facades by use case and push rules down into the domain. Adapter details in [Adapter vs Facade and Decorator](https://steelreed.com/en/interview/oop-design/adapter-pattern-vs-facade-decorator/).

## Follow-up questions

- **Does a facade own the transaction?** Usually: `@Transactional` on the facade method so the whole use case commits or rolls back together.
- **Facade vs Mediator?** A facade is an entry from outside; a mediator coordinates objects talking to each other.
- **Trap:** "With a facade you may not call the classes below directly." A facade is a shortcut, not a wall.
