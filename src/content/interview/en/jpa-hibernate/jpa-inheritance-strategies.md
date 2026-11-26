---
title: "What inheritance strategies does JPA offer, and how does @MappedSuperclass differ?"
level: mid
access: free
order: 90
tags: [inheritance, mapping]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-owning-side-mappedby]
---

## Short answer

JPA has three `@Inheritance` strategies: `SINGLE_TABLE` (all subclasses in one table with a discriminator column), `JOINED` (a table per class, joined by primary key) and `TABLE_PER_CLASS` (a full table per concrete class). `@MappedSuperclass` isn't entity inheritance: it just shares fields (id, `createdAt`, `version`) with child entities, has no table of its own and can't be queried polymorphically.

## Deep dive

| Strategy | Pros | Cons |
|---|---|---|
| `SINGLE_TABLE` (default) | Fastest, no joins, cheap polymorphic queries | Subclass columns must be nullable, wide table |
| `JOINED` | Normalised, keeps `NOT NULL` | Every read joins; polymorphic queries join all subclass tables |
| `TABLE_PER_CLASS` | Independent tables | Polymorphic queries use `UNION ALL`, no `IDENTITY` ids |

```java
@Entity @Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "type")
abstract class Payment { @Id Long id; BigDecimal amount; }
@Entity @DiscriminatorValue("CARD") class CardPayment extends Payment { String last4; }
```

How to choose:

- Few subclasses differing by a few columns, frequent shared queries ("all payments of an order") → `SINGLE_TABLE`.
- Subclasses differing by many columns, strict constraints needed → `JOINED`.
- Only reusing audit fields, never querying "all of them" → `@MappedSuperclass`.
- `TABLE_PER_CLASS` is rarely a good choice.

## Tips & follow-ups

- Senior angle: composition often beats inheritance; one table with a JSON column for type-specific attributes is another option.
- Follow-up: what's a polymorphic query? `select p from Payment p` returns every subclass.
- **Common misconception:** `@MappedSuperclass` is an `@Inheritance` strategy. It's Java-level inheritance only, with no database relationship.
