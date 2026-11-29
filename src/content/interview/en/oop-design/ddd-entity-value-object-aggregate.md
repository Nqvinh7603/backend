---
title: "What are entities, value objects and aggregates in DDD, and how do you draw aggregate boundaries?"
level: mid
access: free
order: 710
subtopic: ddd
tags: [ddd, aggregate, value-object]
posts: [ddd-va-cau-truc-package]
related: [ddd-application-vs-domain-service, ddd-bounded-context-integration, domain-model-vs-jpa-entity]
---

## Short answer

An **entity** has an **identity** that lasts its whole lifecycle (`Order` with an `orderId`); two entities are equal when they **share the id**. A **value object** has no identity, is equal when **all its values are equal**, and should be **immutable** (`Money`, `Address`, `DateRange`). An **aggregate** is a cluster of entities/value objects **guarded by an aggregate root**: a consistency boundary where **every change goes through the root**, and **one transaction should modify one aggregate**.

## 1. How do the three concepts differ?

| Concept | Equal when | Mutable | Example |
|---|---|---|---|
| Entity | same id | Yes | `Order`, `Customer` |
| Value object | same values | No (immutable) | `Money`, `Address` |
| Aggregate | (it's a cluster) | through the root | `Order` + its `OrderLine`s |

## 2. What does the code look like?

```java
public record Money(BigDecimal amount, Currency currency) {
    public Money { if (amount.signum() < 0) throw new IllegalArgumentException("negative"); }
    public Money plus(Money o) { requireSame(o); return new Money(amount.add(o.amount), currency); }
}

public class Order {                                // aggregate root
    private final OrderId id;
    private final List<OrderLine> lines = new ArrayList<>();
    private OrderStatus status;
    public void addLine(ProductId p, int qty, Money price) {
        if (status != OrderStatus.DRAFT) throw new OrderNotEditableException(id);
        if (lines.size() >= 100) throw new TooManyLinesException(id);
        lines.add(new OrderLine(p, qty, price));    // the root keeps the invariant
    }
}
```

`Money` avoids **primitive obsession**: validation in one place, and you can't add VND to USD.

## 3. What rules guide aggregate boundaries?

Following Vaughn Vernon:
1. **Wrap true invariants** that must be consistent immediately (order total = sum of lines), not every relationship in the ERD.
2. **Small aggregates**: `Customer` doesn't hold every `Order`; big aggregates cause lock contention and slow loads.
3. **Reference other aggregates by id** (`CustomerId`), not by object.
4. **Eventual consistency between aggregates**: after placing an order, publish a domain event to decrement stock in `Inventory` in a separate transaction.

## Summary

- Entity: identity. Value object: values, immutable.
- Aggregate: a cluster with a root, a consistency boundary.
- One transaction modifies one aggregate.
- Small aggregates, referenced by id, eventually consistent with each other.

## Follow-up questions

- **How do you map them with JPA?** Value objects via `@Embeddable`/records; aggregate roots get repositories, child entities don't.
- **Two people editing the same aggregate?** Optimistic locking with `@Version` on the root.
- **How do you share experience?** A time an oversized aggregate caused deadlocks/lock contention, and how you split it.
- **Trap:** "An aggregate = a parent table with child tables from the ERD." Boundaries come from business invariants, not foreign keys.
