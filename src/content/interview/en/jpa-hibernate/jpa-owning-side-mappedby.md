---
title: "What is the owning side of a JPA relationship, and what is mappedBy for?"
level: junior
access: free
order: 310
subtopic: relationships
tags: [relationships, mappedby, foreign-key]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-cascade-remove-vs-orphan-removal, jpa-many-to-many-vs-join-entity, jpa-fetch-type-lazy-vs-eager]
---

## Short answer

In a one-to-many relation, **the foreign key always lives in the "many" table** (`order_item.order_id`), because a row can hold only one value. The side holding the foreign key is the **owning side**, usually the `@ManyToOne`; **only changes on the owning side are written to the DB**. **`mappedBy`** marks the other side as the **inverse side**: "this relation is already mapped by that field", so Hibernate creates no extra column or join table.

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

## Summary

- The foreign key is in the "many" table; that side is the owner.
- Only the owning side is written to the DB.
- `mappedBy` goes on the side without the foreign key.
- Use a helper method to sync both sides.

## Follow-up questions

- **Where does the foreign key go in `@OneToOne`?** In the dependent table; ideally use `@MapsId` to share the primary key.
- **Does every relation need both directions?** No. Large collections (thousands of elements) should drop the `@OneToMany` and be queried through a repository.
- **What does `mappedBy` point to?** The field name in the other entity, not a column name.
- **Trap:** "`mappedBy` goes on the side with the foreign key." The opposite: it goes on the side without it.
