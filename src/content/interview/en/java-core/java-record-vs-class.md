---
title: "What is a record, how does it differ from a normal class, and can it be a JPA entity?"
level: junior
access: free
order: 1030
tags: [record, java-17, jpa]
posts: [java-17-21-record-sealed-pattern-matching]
related: [sealed-interface-pattern-matching-switch, java-8-to-21-upgrade]
---

## Short answer

A record (Java 16) is an immutable data carrier: you declare the components once and the compiler generates `private final` fields, a canonical constructor, accessors `name()` (no `get` prefix), and `equals`, `hashCode`, `toString` over all components. Records are implicitly `final`, extend `java.lang.Record`, and can't add instance fields beyond their components, but they can implement interfaces and have methods and static fields. Don't use a record as a JPA entity; it's a great fit for DTOs and projections.

## Deep dive

```java
public record Money(BigDecimal amount, String currency) {
    public Money {                                   // compact constructor: validate
        Objects.requireNonNull(amount);
        if (amount.signum() < 0) throw new IllegalArgumentException("negative");
        currency = currency.toUpperCase();
    }
    public Money plus(Money o) { return new Money(amount.add(o.amount), currency); }
}
```

### Why not a JPA entity
- JPA/Hibernate needs a no-arg constructor and often creates proxy subclasses for lazy loading; a record is `final` and has no no-arg constructor.
- Entities have a lifecycle and mutable state (dirty checking, `@Version`, ids generated after persist); records are immutable.
- `equals/hashCode` over all fields is wrong for entities (use the id or a business key).

### Where records fit in the persistence layer
- DTO projections: `select new com.acme.OrderSummary(o.id, o.total) from Order o`, or Spring Data interface/record projections.
- `@Embeddable` (Hibernate 6.2+ supports record embeddables), value objects like `Money`.
- JDBC results (`JdbcClient`, `RowMapper`), request/response DTOs, Kafka messages, map/cache keys.

## Tips & follow-ups

- Records are only shallowly immutable: a `List` component can still be mutated, so copy with `List.copyOf` in the compact constructor.
- Follow-up: "Record vs Lombok `@Value`?" → records are a language feature and support record patterns in `switch`; Lombok is more flexible (builders, inheritance).
- Jackson 2.12+ deserializes records directly through the canonical constructor.
- **Common misconception:** a record is just syntactic sugar. It's also a semantic contract: state = the components, which enables deconstruction in pattern matching.
