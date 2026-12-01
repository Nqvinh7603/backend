---
title: "How do you implement equals/hashCode for a JPA entity?"
level: senior
access: pro
order: 240
subtopic: persistence-context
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
---

## Short answer

An entity's `equals/hashCode` must be **stable across every state** (new, managed, detached) and **with proxies**. Base it on an immutable **business key**, or on the **id** with `hashCode` returning a **constant**; don't use Lombok `@Data`.

```mermaid
flowchart TD
  Q1{"Id is a UUID set<br/>in the constructor?"} -->|"yes"| A["use id for both"]
  Q1 -->|"no"| Q2{"Immutable, unique<br/>business key?"}
  Q2 -->|"yes"| B["equals by business key"]
  Q2 -->|"no"| C["equals by id<br/>constant hashCode"]
```

**3 points to say:**

1. A `hashCode` based on an id **generated at persist** makes the entity **"vanish"** from a `HashSet` after saving, because the id changes from `null`.
2. Use **`instanceof`** instead of `getClass()` and **getters** instead of fields, because a **proxy** is a subclass with unloaded fields.
3. **No Lombok `@Data`/`@EqualsAndHashCode`** on entities: it uses every field, lazy associations included.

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

## Follow-up questions

- **What if you don't override them?** Object identity is used: correct within one persistence context, wrong when comparing entities across contexts or detached.
- **What about `@EmbeddedId`?** The `@Embeddable` key class must implement `equals/hashCode` over all key fields.
- **What shows you've hit the real bug?** Mentioning proxies: `instanceof` instead of `getClass()`, getters instead of fields.
- **Trap:** "Using the id is always right." A `null` id before persist breaks the `HashSet` contract.
