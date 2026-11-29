---
title: "What is a record, how does it differ from a normal class, and can it be a JPA entity?"
level: junior
access: free
order: 440
subtopic: classes-enums-records
tags: [record, java-17, jpa]
posts: [java-17-21-record-sealed-pattern-matching]
related: [sealed-interface-pattern-matching-switch, java-8-to-21-upgrade]
---

## Short answer

A **record** (Java 16) is a class that **carries immutable data**: declare the components once and the compiler generates `private final` fields, a constructor, `name()` accessors and `equals`/`hashCode`/`toString`. Records are implicitly `final` and can't add instance fields. **Don't use them as JPA entities**, but they are **great as DTOs and projections**.

## 1. What does a record generate?

```java
public record Money(BigDecimal amount, String currency) {
    public Money {                               // compact constructor: validation
        Objects.requireNonNull(amount);
        if (amount.signum() < 0) throw new IllegalArgumentException("negative");
        currency = currency.toUpperCase();
    }
    public Money plus(Money o) { return new Money(amount.add(o.amount), currency); }
}
```

- **A `private final` field** per component.
- **A full constructor** (the canonical constructor).
- **Accessors** `amount()`, without a `get` prefix.
- **`equals`, `hashCode`, `toString`** based on every component.

## 2. How does a record differ from a regular class?

| Criterion | Record | Regular class |
|---|---|---|
| Extend another class | No (already extends `java.lang.Record`) | Yes |
| `final` | Always | Optional |
| Extra instance fields | No | Yes |
| Interfaces, methods, static fields | Yes | Yes |

## 3. Why not a JPA entity?

- **Proxies and constructors**: Hibernate needs a no-arg constructor and creates proxy subclasses for lazy loading; a record is `final` with no no-arg constructor.
- **Lifecycle**: entities change state (dirty checking, `@Version`, ids generated after persist); records are immutable.
- **`equals`/`hashCode`**: all-field equality doesn't suit entities (use the id or a business key).

## 4. Where do records fit in the persistence layer?

- **DTO projections**: `select new com.acme.OrderSummary(o.id, o.total) from Order o`, or Spring Data projections.
- **`@Embeddable`**: Hibernate 6.2+ supports embeddable records; value objects like `Money`.
- **Others**: JDBC results (`JdbcClient`, `RowMapper`), request/response DTOs, Kafka messages, map/cache keys.

## Summary

- Record = immutable data, little code, correct `equals` for free.
- Always `final`, no extra instance fields, accessors are `x()`.
- Not for entities; for DTOs, projections, value objects.
- Only shallowly immutable: copy collections in the compact constructor.

## Follow-up questions

- **Is a record fully immutable?** No, a `List` component can still change; use `List.copyOf` in the compact constructor.
- **Record vs Lombok `@Value`?** A record is a language feature that supports record patterns in `switch`; Lombok is more flexible (builders, inheritance).
- **Can Jackson read records?** Jackson 2.12+ deserializes them directly through the canonical constructor.
- **Trap:** "A record is just shorthand." It is a semantic contract: state = the components, which enables deconstruction in pattern matching.
