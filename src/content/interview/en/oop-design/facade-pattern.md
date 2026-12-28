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

A Facade gathers calls to several classes behind one method. An Adapter changes an existing interface to fit its caller. A facade that takes on business rules turns into a god class.

```mermaid
flowchart TD
  C["Controller"] -->|"placeOrder()"| F["CheckoutFacade"]
  F --> I["InventoryService"]
  F --> P["PaymentService"]
  F --> S["ShippingService"]
```

**3 points to say:**

1. A facade hides the order of many calls.
2. Adapter makes an interface fit, Facade makes calling simpler.
3. A facade coordinates; it holds no rules.

## 1. `placeOrder()` gathers four checkout steps

The controller receives `POST /checkout` and only calls `placeOrder`. Holding stock, taking payment, creating the order and booking shipping all sit behind that call. The mobile app or an order import job can call the same method without copying the four steps.

```java
public OrderId placeOrder(Cart cart, PaymentInfo pay) {
    inventory.reserve(cart.items());                 // 1. hold stock
    var charge = payment.charge(cart.total(), pay);  // 2. take payment
    var order = orders.create(cart, charge);         // 3. create the order
    shipping.schedule(order);                        // 4. book shipping
    return order.id();
}
```

Among libraries, `JdbcTemplate` is an easy example: one `query(...)` call opens the connection, walks the `ResultSet` and closes resources. SLF4J is a facade too, in front of Logback or Log4j2.

If the payment gateway offers `pay(cents)` and your code needs `charge(Money)`, the class that converts between them is an Adapter. More in [Adapter vs Facade and Decorator](https://steelreed.com/en/interview/oop-design/adapter-pattern-vs-facade-decorator/).

## 2. Discount rules in a facade turn it into a god class

Adding a few lines of discount logic to `placeOrder` is convenient, and then comes the rule that blocks customers in debt. By then, testing one discount means mocking inventory, payment and shipping, and the quote flow can't reuse the rule.

Move discount rules to `Cart` or a separate domain class and let the facade call them. If the facade is already too long, split it by use case, for example `CheckoutFacade` and `RefundFacade`.

## Follow-up questions

- **Can `@Transactional` go on the facade?** Yes, for steps that write to the same DB. Money already charged through a gateway doesn't roll back with it, so you have to issue a refund.
- **Facade vs Mediator?** A facade serves code calling in from outside. A mediator coordinates objects that need to talk to each other.
- **Trap:** A facade doesn't forbid calling the classes below it directly. Force every call through it and it fills up with methods that only forward.
