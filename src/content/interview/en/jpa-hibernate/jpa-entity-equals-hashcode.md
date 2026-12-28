---
title: "How do you implement equals/hashCode for a JPA entity?"
level: senior
access: pro_only
order: 240
subtopic: persistence-context
tier: extended
tags: [equals-hashcode, entity, identity]
posts: [orm-va-jpa]
related: [jpa-many-to-many-vs-join-entity, jpa-entity-states-persist-merge]
quiz:
  question: "An entity's `hashCode()` uses its `id`, generated at persist. You add a new entity to a `HashSet`, then persist it. What does `set.contains(entity)` return?"
  options:
    - "`true`, since it is still the same object"
    - "`false`: the hashCode changed when the id went from `null` to a value"
    - "`true`, since Hibernate rehashes the `HashSet` bucket"
    - "It throws `LazyInitializationException` while computing hashCode"
  answer: 1
  why: "A `HashSet` files the entity by its hashCode at insert time; a new id means a new hashCode, the lookup hits the wrong bucket, so `contains` is false. Fix: constant `hashCode`, `equals` on non-null id."
  wrong:
    - "`contains` does not start with `==`: it picks a bucket from the current hashCode, which has changed, so it looks in the wrong one."
    - "A `HashSet` is a plain Java collection; Hibernate does not know the entity sits in it and rehashes nothing."
    - "`hashCode` only reads the entity's own `id` field and touches no lazy association, so no exception is thrown."
---

## Short answer

An entity's `equals/hashCode` must give the same result before and after saving, proxies included. Use an immutable business key, or the id with a constant `hashCode`.

```mermaid
flowchart TD
  Q1{"Id is a UUID made<br/>in the constructor?"} -->|"yes"| A["use the id for both"]
  Q1 -->|"no"| Q2{"Immutable<br/>business key?"}
  Q2 -->|"yes"| B["equals on the business key"]
  Q2 -->|"no"| C["equals on id<br/>constant hashCode"]
```

**3 points to say:**

1. With a `hashCode` on an id assigned at save, a `HashSet` can no longer find the entity.
2. Use `instanceof` and getters because of proxies.
3. Never put Lombok `@Data` on an entity.

## 1. An id-based `hashCode` changes after `persist`

The last line below returns `false`, even though `order` is the very object that was just added:

```java
Set<Order> set = new HashSet<>();
set.add(order);              // hashCode computed with id = null
em.persist(order); em.flush();
set.contains(order);         // false: the hashCode changed
```

At `add` time the id is `null`, so the `HashSet` puts `order` in the bucket for `null`. After `persist` the id has a value, `hashCode` returns another number and `contains` looks in another bucket.

## 2. `equals` on the id, constant `hashCode`

```java
public boolean equals(Object o) {
    if (this == o) return true;
    if (!(o instanceof Order other)) return false;   // a proxy is a subclass
    return id != null && id.equals(other.getId());   // getter: proxy fields not loaded
}
public int hashCode() { return Order.class.hashCode(); }   // constant, same value for a proxy
```

Two unsaved entities both have a `null` id, and the `id != null` check keeps them from being treated as equal. Comparing with `getClass()` would put an entity and its own proxy in two different classes.

This puts every `Order` in one bucket. For a collection of a few dozen entities that hardly matters; for a set of thousands, use a business key or a UUID created in the constructor.

## 3. Lombok `@Data` pulls lazy relations into `equals`

`@Data` puts every field into `equals`, `hashCode` and `toString`. Just logging an `Order` loads its `items`: with an open session that is an extra SELECT, without one a `LazyInitializationException`. In a two-way relation the two sides call each other until `StackOverflowError`.

## Follow-up questions

- **What if you don't override them?** Java compares by object: right inside one persistence context, wrong for the same row loaded in two contexts.
- **What about `@EmbeddedId`?** The key class must implement `equals/hashCode` over all key fields.
- **Trap:** Let the IDE generate `hashCode` from the id and tests with saved entities still pass. The bug only shows when a new entity goes into a `Set` before it is saved.
