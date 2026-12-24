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
  why: "One transaction changes one aggregate; aggregates reference each other by id and are eventually consistent. Changing both in one transaction bloats boundaries and causes lock contention."
  wrong:
    - "Changing two aggregates in one transaction holds wider, longer locks. The rule is one aggregate per transaction."
    - "Inventory is shared by many orders and has its own lifecycle, so it cannot live inside one `Order`."
    - "Aggregates refer to each other by id. Editing the object directly bypasses `Inventory`'s root and its rules."
---

## Short answer

An **entity** is equal by **id**; a **value object** is equal when **all its values are equal** and should be immutable. An **aggregate** is a cluster of objects with **a single entry point**, the root.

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

## 1. How do the three differ?

Like people and money: two people with the same name are still two people (entity, they have IDs); two 100k notes are interchangeable (value object).

| Concept | Equal when | Example |
|---|---|---|
| Entity | same id | `Order`, `Customer` |
| Value object | all values equal, immutable | `Money`, `Address` |
| Aggregate | a cluster, changed via the root | `Order` + its `OrderLine`s |

## 2. How does the root protect the rules?

```java
public void addLine(ProductId p, int qty, Money price) {     // in Order (root)
    if (status != OrderStatus.DRAFT) throw new OrderNotEditableException(id);
    if (lines.size() >= 100) throw new TooManyLinesException(id);
    lines.add(new OrderLine(p, qty, price));
}
```

Nobody changes `lines` from outside, so the rules always hold.

## 3. How do you draw aggregate boundaries?

- **Around rules that must hold immediately** (total = sum of lines), not along foreign keys.
- **Keep aggregates small**: `Customer` does not contain every `Order`, or you get lock contention and slow loads.
- **Refer to other aggregates by id**; after placing an order, publish an event so `Inventory` reduces stock in its own transaction.

## Follow-up questions

- **How does it map to JPA?** Value objects use `@Embeddable`; only aggregate roots get repositories.
- **Two users editing one aggregate?** Optimistic locking with `@Version` on the root.
- **Trap:** "An aggregate = a parent table and its child tables from the ERD." Boundaries come from business rules, not foreign keys.
