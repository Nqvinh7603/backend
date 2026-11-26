---
title: "What is the owning side of a JPA relationship, and what is mappedBy for?"
level: junior
access: free
order: 60
tags: [relationships, mappedby, foreign-key]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-cascade-remove-vs-orphan-removal, jpa-many-to-many-vs-join-entity, jpa-fetch-type-lazy-vs-eager]
---

## Short answer

In a one-to-many relationship the foreign key always lives in the "many" table (`order_item` has `order_id`), because a row can hold only one value. The side holding the foreign key is the owning side, usually the `@ManyToOne`; only changes on the owning side get written to the database. `mappedBy` marks the other side as the inverse side — "this relationship is already mapped by that field" — so Hibernate doesn't create extra columns or a join table.

## Deep dive

```java
@Entity class Order {
    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<OrderItem> items = new ArrayList<>();
    public void addItem(OrderItem i) { items.add(i); i.setOrder(this); }
}
@Entity class OrderItem {
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "order_id")
    private Order order;   // owning side
}
```

If you only call `order.getItems().add(item)` and forget `item.setOrder(order)`, `order_id` ends up null: Hibernate ignores the inverse side when writing. Hence a helper method that syncs both sides.

A unidirectional `@OneToMany` with no `@JoinColumn` and no `mappedBy` is treated as a join-table relationship `order_items(order_id, items_id)`: every add is an INSERT into the join table, sometimes even delete-all-then-reinsert. Adding `@JoinColumn(name = "order_id")` uses the child's foreign key but still issues an INSERT followed by a separate UPDATE to set it. The best default is bidirectional with `@ManyToOne` as owner, or just a unidirectional `@ManyToOne`.

## Tips & follow-ups

- Follow-up: where does the foreign key go in `@OneToOne`? In the dependent table; ideally share the primary key with `@MapsId`.
- Senior angle: not every relationship needs both directions; for large collections (thousands of rows) drop the `@OneToMany` and query via a repository.
- **Common misconception:** `mappedBy` goes on the side with the foreign key. It's the opposite.
