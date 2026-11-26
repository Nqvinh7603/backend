---
title: "How do you implement equals/hashCode for a JPA entity?"
level: senior
access: pro
order: 160
tags: [equals-hashcode, entity, identity]
posts: [orm-va-jpa]
related: [jpa-many-to-many-vs-join-entity, jpa-entity-states-persist-merge]
---

## Short answer

An entity's `equals/hashCode` must stay stable across all states (new, managed, detached) and work with proxies. Two safe options: base them on an immutable, unique business key (email, ISBN), or on the id with a `hashCode` that returns a per-class constant and an `equals` that treats id-less entities as different. Don't use Lombok's `@Data`/`@EqualsAndHashCode` on entities.

## Deep dive

The problem with generated ids: before `persist` the id is `null`; after flush it has a value. If `hashCode` uses the id, an entity added to a `HashSet` while new "vanishes" after saving because it sits in the wrong bucket.

```java
@Override public boolean equals(Object o) {
    if (this == o) return true;
    if (!(o instanceof Order other)) return false;      // instanceof, not getClass(): proxies are subclasses
    return id != null && id.equals(other.getId());      // getter, since proxy fields aren't loaded
}
@Override public int hashCode() { return getClass().hashCode(); }
```

A constant `hashCode` puts all entities in one bucket, but entity collections are usually small, so it's acceptable. If the id is a UUID assigned in the constructor, just use the id in both methods — simplest of all.

Why avoid Lombok's default `@Data`/`@EqualsAndHashCode`/`@ToString`: they include every field, including LAZY collections. Calling `hashCode` or `toString` triggers lazy loading, which can cause `LazyInitializationException`, N+1, or infinite recursion on bidirectional links.

An `@Embeddable` used as an `@EmbeddedId` must implement `equals/hashCode` over all key fields.

## Tips & follow-ups

- Follow-up: what if you don't override them? Object identity is used — correct within one persistence context, wrong when comparing across contexts/detached instances.
- Senior angle: mentioning proxies (`instanceof`, getters) shows you've hit the real bugs.
- **Common misconception:** just use the id. A `null` id before persist breaks the `HashSet` contract.
