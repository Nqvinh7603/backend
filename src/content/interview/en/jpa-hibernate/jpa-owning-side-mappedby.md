---
title: "What is the owning side of a JPA relationship, and what is mappedBy for?"
level: junior
access: pro
order: 310
subtopic: relationships
tags: [relationships, mappedby, foreign-key]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-cascade-remove-vs-orphan-removal, jpa-many-to-many-vs-join-entity, jpa-fetch-type-lazy-vs-eager]
quiz:
  question: "`Order.items` is the `mappedBy` side, `OrderItem.order` the `@ManyToOne`, column nullable. You only call `order.getItems().add(item)` and save (with cascade). What is the item's `order_id`?"
  options:
    - "The order's id, because Hibernate syncs both sides"
    - "An error, because `mappedBy` forbids adding to the collection"
    - "Hibernate runs an extra UPDATE to fill in `order_id`"
    - "`null`, because on write Hibernate reads only the owning `item.order`"
  answer: 3
  why: "Hibernate ignores the inverse side when writing; only `item.order` decides the foreign key. Use a helper method that sets both sides."
  wrong:
    - "Hibernate does not sync the two sides. Your code must call `item.setOrder(order)`, usually through a helper method."
    - "Adding to a `mappedBy` collection is perfectly legal and raises nothing; it just does not decide the foreign key."
    - "The extra UPDATE appears only when the collection owns the link (`@OneToMany` with `@JoinColumn`). A `mappedBy` side is ignored on write."
---

## Short answer

The side that holds the foreign key is the owning side, usually `@ManyToOne`. On write, Hibernate reads only that side. `mappedBy` marks the other one.

```mermaid
flowchart TD
  O["Order<br/>@OneToMany mappedBy"] -->|"ignored when writing"| T["order_item table<br/>order_id column"]
  I["OrderItem<br/>@ManyToOne"] -->|"writes the foreign key"| T
```

**3 points to say:**

1. The foreign key is in the "many" table; that side owns it.
2. `mappedBy` goes on the side without the foreign key.
3. Write a helper method that sets both sides.

## 1. Changing only the `mappedBy` side leaves `order_id` null

```java
order.getItems().add(item);   // only changes the mappedBy side
// no item.setOrder(order) → order_id = null
```

Cascade does INSERT the item, but its `order_id` is empty. The DB has a single column linking the two tables, while Java describes that link in two places: `order.items` and `item.order`. Hibernate has to trust one of them, and it trusts `item.order` because that field maps to the `order_id` column. If the column is `NOT NULL` the INSERT fails, which is at least easier to notice.

## 2. Write a helper method that sets both sides

Don't leave it to callers to remember. Give `Order` an `addItem` method and use it everywhere:

```java
@Entity class Order {
    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL)
    private List<OrderItem> items = new ArrayList<>();
    public void addItem(OrderItem i) { items.add(i); i.setOrder(this); }   // set both sides
}
```

`i.setOrder(this)` decides what goes into the column. `items.add(i)` lets later code in the same transaction see the new item when it looks at the order. The `"order"` in `mappedBy` is the name of the field in `OrderItem`.

## 3. Which table holds the foreign key for each relation

| Annotation | Example | Foreign key |
|---|---|---|
| `@OneToOne` | User ↔ Profile | dependent table, with `UNIQUE` |
| `@ManyToOne` / `@OneToMany` | Order → OrderItem | the "many" table |
| `@ManyToMany` | Student ↔ Course | a join table |

## Follow-up questions

- **What is wrong with a one-way `@OneToMany`?** It creates an extra join table, or extra UPDATEs if you use `@JoinColumn`. Mapping both ways with `@ManyToOne` as the owner is cleaner.
- **Do you have to map both directions?** No. Often `@ManyToOne` alone is enough, and you query by `order_id` when you need the items.
- **Trap:** The name `mappedBy` sounds like "mapped by this column", so people put it on the side with the foreign key. It belongs on the side without the column.
