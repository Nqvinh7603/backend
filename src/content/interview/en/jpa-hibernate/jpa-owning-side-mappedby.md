---
title: "What is the owning side of a JPA relationship, and what is mappedBy for?"
level: junior
access: free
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
---

## Short answer

In a 1-n relation, **the foreign key lives in the "n" side's table**; the side holding it is the **owning side** (usually `@ManyToOne`), and **only changes on the owning side are written to the DB**. **`mappedBy`** marks the other side as the **inverse side**.

```mermaid
flowchart TD
  O["Order<br/>@OneToMany mappedBy"] -->|"inverse: ignored on write"| T["order_item table<br/>order_id column"]
  I["OrderItem<br/>@ManyToOne"] -->|"owning: writes the FK"| T
  H["addItem helper<br/>sets both sides"] --> O
  H --> I
```

**3 points to say:**

1. The foreign key is in **the "n" side's table**, which is the **owning side**; Hibernate **ignores the inverse side** on write.
2. **`mappedBy`** goes on the side **without the foreign key**; forget `item.setOrder(order)` and `order_id = null`, so use a **helper method** that syncs both sides.
3. **Unidirectional `@OneToMany`** produces poor SQL (an extra join table or extra UPDATEs); bidirectional with an owning `@ManyToOne` is the cleanest.

## 1. How do you map both directions?

```java
@Entity class Order {
    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<OrderItem> items = new ArrayList<>();
    public void addItem(OrderItem i) { items.add(i); i.setOrder(this); }   // keep both sides in sync
}
@Entity class OrderItem {
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "order_id")
    private Order order;   // owning side
}
```

## 2. What if you forget to set the owning side?

```java
order.getItems().add(item);   // only the inverse side changed
// missing item.setOrder(order) → order_id = null
```

Hibernate **ignores the inverse side** when writing. So always write a helper method that syncs both sides.

## 3. What's wrong with a unidirectional `@OneToMany`?

| Mapping | Generated SQL |
|---|---|
| No `@JoinColumn`, no `mappedBy` | A join table `order_items(order_id, items_id)`, sometimes delete-all then reinsert |
| With `@JoinColumn(name = "order_id")` | INSERT, then a separate UPDATE to set the foreign key |
| Bidirectional, `@ManyToOne` owning | INSERT with `order_id` already set, the cleanest |

Usually best: bidirectional with the `@ManyToOne` as owner, or just a unidirectional `@ManyToOne`.

## 4. How are the three relationship types mapped?

| Annotation | Example | Where the foreign key lives |
|---|---|---|
| `@OneToOne` | User ↔ UserProfile | The dependent table (`user_profile.user_id UNIQUE`) |
| `@ManyToOne` / `@OneToMany` | Order → OrderItem | The "many" table (`order_item.order_id`) |
| `@ManyToMany` | Student ↔ Course | A join table `student_course` |

All three should use `fetch = LAZY`; once the join table gets extra columns (enrollment date, grade), split it into its own entity.

## Follow-up questions

- **Where does the foreign key go in `@OneToOne`?** In the dependent table; ideally use `@MapsId` to share the primary key.
- **Does every relation need both directions?** No. Large collections (thousands of elements) should drop the `@OneToMany` and be queried through a repository.
- **What does `mappedBy` point to?** The field name in the other entity, not a column name.
- **Trap:** "`mappedBy` goes on the side with the foreign key." The opposite: it goes on the side without it.
