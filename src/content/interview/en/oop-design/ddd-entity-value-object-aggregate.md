---
title: "What are entities, value objects and aggregates in DDD, and how do you draw aggregate boundaries?"
level: mid
access: pro
order: 810
subtopic: ddd
tags: [ddd, aggregate, value-object]
posts: [ddd-va-cau-truc-package]
related: [ddd-application-vs-domain-service, ddd-bounded-context-integration, domain-model-vs-jpa-entity]
quiz:
  question: "Placing an order must create an `Order` aggregate and decrement stock in an `Inventory` aggregate. Per aggregate rules, how?"
  options:
    - "One transaction changes both so they are always consistent at once"
    - "Merge `Inventory` into `Order` as one large aggregate"
    - "Each transaction changes one aggregate; the other updates via an event"
    - "`Order` holds an object reference to `Inventory` and edits it directly"
  answer: 2
  why: "One transaction changes one aggregate; aggregates reference each other by id and are eventually consistent. Changing both in one transaction makes the boundary too wide and causes lock contention."
  wrong:
    - "Changing two aggregates in one transaction holds wider, longer locks. The rule is one aggregate per transaction."
    - "Inventory is shared by many orders and has its own lifecycle, so it cannot live inside one `Order`."
    - "Aggregates refer to each other by id. Editing the object directly bypasses `Inventory`'s root and its rules."
---

## Short answer

Entities are equal when their ids match; value objects are equal when all their values match. An aggregate is a cluster of objects you change only through one object, the root.

```mermaid
flowchart TD
  X["Outside code"] -->|"calls only the root"| R["Order: aggregate root"]
  R --> L["OrderLine: entity"]
  R --> V["Money: value object"]
  R -->|"refers by id"| C["Customer: another aggregate"]
```

**3 points to say:**

1. Entities compare by id, value objects by value.
2. Every change goes through the aggregate root.
3. One transaction changes one aggregate.

## 1. `Order` compares by id, `Money` by value

Order 1001 with a new delivery address is still order 1001, so `Order` is an entity. Two `Money` objects of 100,000 VND are interchangeable, so `Money` is a value object. Value objects should be immutable: for a different amount, create a new object.

An `Order` and its `OrderLine`s form one aggregate, with `Order` as the root.

## 2. `addLine` on the root protects the order's rules

```java
public void addLine(ProductId p, int qty, Money price) {     // in Order (root)
    if (status != OrderStatus.DRAFT) throw new OrderNotEditableException(id);
    if (lines.size() >= 100) throw new TooManyLinesException(id);
    lines.add(new OrderLine(p, qty, price));
}
```

An order that is already placed, or already has 100 lines, accepts no more. For this to hold, `Order` must not hand out `lines` as a modifiable list. A single `order.getLines().add(...)` somewhere skips both checks.

## 3. Draw the aggregate around rules that must hold immediately

The total must equal the sum of the lines at the moment of saving, so `Order` and `OrderLine` stay together. `Customer` has no such rule with all its past orders. Including them only slows loading and makes two orders from one customer compete for a lock, so `Order` keeps just a `customerId`.

Stock is a separate aggregate too. After the order is placed, `Order` publishes an event and `Inventory` reduces stock in another transaction. In return, stock updates slightly late and you need a step for when items have run out.

## Follow-up questions

- **How does it map to JPA?** Value objects use `@Embeddable`; only aggregate roots get repositories.
- **Two users editing one aggregate?** Optimistic locking with `@Version` on the root.
- **Trap:** Reading the ERD and grouping a parent table with all its child tables as one aggregate. A foreign key says data is related, not that it must be correct at the same moment.
