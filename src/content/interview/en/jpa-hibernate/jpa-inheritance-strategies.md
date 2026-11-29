---
title: "What inheritance strategies does JPA offer, and how does @MappedSuperclass differ?"
level: mid
access: free
order: 340
subtopic: relationships
tags: [inheritance, mapping]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-owning-side-mappedby]
---

## Short answer

JPA has three **`@Inheritance`** strategies: **`SINGLE_TABLE`** (all subclasses share one table with a discriminator column), **`JOINED`** (one table per class, joined by primary key) and **`TABLE_PER_CLASS`** (one full table per concrete class). **`@MappedSuperclass`** is not entity inheritance: it only shares fields (id, `createdAt`, `version`), has no table of its own and can't be queried polymorphically.

## 1. How do the three strategies compare?

| Strategy | Pros | Cons |
|---|---|---|
| `SINGLE_TABLE` (default) | Fastest, no joins, cheap polymorphic queries | Subclass columns must be nullable, wide table |
| `JOINED` | Normalized, keeps `NOT NULL` | Reads need joins; polymorphic queries join every subtable |
| `TABLE_PER_CLASS` | Independent tables | Polymorphic queries use `UNION ALL`, no `IDENTITY` |

## 2. How do you write SINGLE_TABLE?

```java
@Entity @Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "type")
abstract class Payment { @Id Long id; BigDecimal amount; }

@Entity @DiscriminatorValue("CARD")
class CardPayment extends Payment { String last4; }   // rows with type = 'CARD'
```

## 3. Which do you pick?

- **Few subclasses**, differing in a few columns, often queried together ("every payment of an order") → `SINGLE_TABLE`.
- **Subclasses differ a lot**, need strict constraints → `JOINED`.
- **Only reusing audit fields**, no "all of them" queries → `@MappedSuperclass`.
- `TABLE_PER_CLASS` is rarely a good choice.

## Summary

- SINGLE_TABLE: one table, fast, nullable columns.
- JOINED: normalized, costs joins.
- TABLE_PER_CLASS: UNION ALL, rarely used.
- `@MappedSuperclass`: shared fields, no DB-level inheritance.

## Follow-up questions

- **What is a polymorphic query?** `select p from Payment p` returns every subclass.
- **Alternatives to inheritance?** Composition is often better; or one table with a JSON column for type-specific attributes.
- **Why can't TABLE_PER_CLASS use IDENTITY?** Ids must be unique across all subtables, but each table has its own auto increment.
- **Trap:** "`@MappedSuperclass` is an `@Inheritance` strategy." It is only Java-level inheritance with no DB relationship.
