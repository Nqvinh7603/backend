---
title: "How do you implement equals/hashCode for a JPA entity?"
level: senior
access: pro
order: 240
subtopic: persistence-context
tags: [equals-hashcode, entity, identity]
posts: [orm-va-jpa]
related: [jpa-many-to-many-vs-join-entity, jpa-entity-states-persist-merge]
---

## Short answer

An entity's `equals/hashCode` must be **stable across every state** (new, managed, detached) and **with proxies**. Two safe options: base them on an immutable, unique **business key** (email, ISBN), or on the **id** with a **constant** `hashCode` per class and an `equals` that treats id-less entities as different. Don't use Lombok's `@Data`/`@EqualsAndHashCode` on entities.

## 1. What's wrong with using the id directly?

Before `persist` the id is `null`; after flush it has a value. With an id-based `hashCode`, an entity added to a `HashSet` while new **"disappears"** once saved, because it sits in the wrong bucket.

```java
Set<Order> set = new HashSet<>();
set.add(order);              // hashCode computed with id = null
em.persist(order); em.flush();
set.contains(order);         // false: the hashCode changed
```

## 2. How do you write the id-based version correctly?

```java
@Override public boolean equals(Object o) {
    if (this == o) return true;
    if (!(o instanceof Order other)) return false;   // instanceof, not getClass(): a proxy is a subclass
    return id != null && id.equals(other.getId());   // getter, because a proxy's fields aren't loaded
}
@Override public int hashCode() { return getClass().hashCode(); }
```

A constant `hashCode` puts every entity in one bucket, but entity collections are usually small, so it's acceptable. If the id is a **UUID assigned in the constructor**, use the id for both; that's simplest.

## 3. Why avoid Lombok `@Data`?

`@Data`, `@EqualsAndHashCode` and `@ToString` include **every field** by default, LAZY collections too:

- **They trigger lazy loading**: `LazyInitializationException` or N+1.
- **Infinite recursion** with bidirectional relations.

## Summary

- Must be stable across new, managed, detached and proxies.
- An immutable business key, or the id + a constant `hashCode`.
- Use `instanceof` and getters because of proxies.
- No Lombok `@Data` on entities.

## Follow-up questions

- **What if you don't override them?** Object identity is used: correct within one persistence context, wrong when comparing entities across contexts or detached.
- **What about `@EmbeddedId`?** The `@Embeddable` key class must implement `equals/hashCode` over all key fields.
- **What shows you've hit the real bug?** Mentioning proxies: `instanceof` instead of `getClass()`, getters instead of fields.
- **Trap:** "Using the id is always right." A `null` id before persist breaks the `HashSet` contract.
