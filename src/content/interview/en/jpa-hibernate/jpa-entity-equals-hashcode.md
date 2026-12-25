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

An entity's `equals/hashCode` must **stay the same in every state** and **work with proxies**. Use an immutable **business key**, or use the **id** with a **constant** `hashCode`; never Lombok `@Data`.

```mermaid
flowchart TD
  Q1{"Id is a UUID made<br/>in the constructor?"} -->|"yes"| A["use the id for both"]
  Q1 -->|"no"| Q2{"Immutable<br/>business key?"}
  Q2 -->|"yes"| B["equals on the business key"]
  Q2 -->|"no"| C["equals on id<br/>constant hashCode"]
```

**3 points to say:**

1. A `hashCode` on an id assigned at save makes the entity "vanish" from a `HashSet`.
2. Use `instanceof` and getters because of proxies.
3. Never put Lombok `@Data` on an entity.

## 1. What is wrong with using the id directly?

Like labelling a box with the shelf number the warehouse assigns later: when you store it there is no number yet, and once it gets one, searching by the new label finds nothing. Before `persist` the id is `null`; only afterwards does it get a value.

```java
Set<Order> set = new HashSet<>();
set.add(order);              // hashCode computed with id = null
em.persist(order); em.flush();
set.contains(order);         // false: the hashCode changed
```

## 2. How do you write it correctly with the id?

```java
public boolean equals(Object o) {
    if (this == o) return true;
    if (!(o instanceof Order other)) return false;   // a proxy is a subclass
    return id != null && id.equals(other.getId());   // getter: proxy fields not loaded
}
public int hashCode() { return Order.class.hashCode(); }   // constant, same value for a proxy
```

A constant `hashCode` puts every entity in one bucket, but entity collections are usually small, so it is acceptable.

## 3. Why avoid Lombok `@Data`?

It puts **every field** into `equals`/`hashCode`/`toString`, including lazy relations: hidden loads (`LazyInitializationException`, N+1) and infinite recursion on two-way relations.

## Follow-up questions

- **What if you do not override them?** Object identity: right inside one persistence context, wrong when comparing entities across contexts.
- **What about `@EmbeddedId`?** The key class must implement `equals/hashCode` over all key fields.
- **Trap:** "Just use the id." A `null` id before saving breaks the `HashSet` contract.
