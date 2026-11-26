---
title: "What are entities, value objects and aggregates in DDD, and how do you draw aggregate boundaries?"
level: mid
access: free
order: 310
tags: [ddd, aggregate, value-object]
posts: [ddd-va-cau-truc-package]
related: [ddd-application-vs-domain-service, ddd-bounded-context-integration, domain-model-vs-jpa-entity]
---

## Short answer

An entity has an identity that persists through its lifecycle (`Order` with an `orderId`); two entities are equal when their ids match. A value object has no identity, is equal when all its values are equal, and should be immutable (`Money`, `Address`, `DateRange`). An aggregate is a cluster of entities/value objects guarded by an aggregate root and forms a consistency boundary: every change goes through the root, and a transaction should modify only one aggregate.

## Deep dive

```java
public record Money(BigDecimal amount, Currency currency) {
    public Money { if (amount.signum() < 0) throw new IllegalArgumentException("negative"); }
    public Money plus(Money o) { requireSame(o); return new Money(amount.add(o.amount), currency); }
}

public class Order {                       // aggregate root
    private final OrderId id;
    private final List<OrderLine> lines = new ArrayList<>();
    private OrderStatus status;
    public void addLine(ProductId p, int qty, Money price) {
        if (status != OrderStatus.DRAFT) throw new OrderNotEditableException(id);
        if (lines.size() >= 100) throw new TooManyLinesException(id);
        lines.add(new OrderLine(p, qty, price));    // invariant kept in the root
    }
}
```

### Rules for aggregate boundaries (Vaughn Vernon)
1. **Wrap true invariants** that must be immediately consistent (order total = sum of lines), not every relationship in the ERD.
2. **Keep aggregates small**: `Customer` doesn't hold a list of every `Order`; big aggregates cause lock contention and slow loads.
3. **Reference other aggregates by id** (`CustomerId`), not by object.
4. **Eventual consistency between aggregates**: after placing an order, publish a domain event to decrement stock in the `Inventory` aggregate in a separate transaction.

Value objects cure "primitive obsession": `Money` instead of a loose `BigDecimal` + `String currency`, validated in one place and impossible to add VND to USD.

## Tips & follow-ups

- JPA mapping: value objects via `@Embeddable`/records; aggregate roots get repositories, child entities don't.
- Common follow-up: two users editing the same aggregate? Optimistic locking with `@Version` on the root.
- Senior angle: describe an aggregate that grew too large, caused deadlocks/lock contention, and how you split it.
- **Common misconception:** "An aggregate is a parent table plus child tables from the ERD." Boundaries come from business invariants, not foreign keys.
