---
title: "What inheritance strategies does JPA offer, and how does @MappedSuperclass differ?"
level: mid
access: free
order: 340
subtopic: relationships
tags: [inheritance, mapping]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-owning-side-mappedby]
quiz:
  question: "`BaseEntity` (id, createdAt) is a `@MappedSuperclass`, and `Order` and `Product` extend it. What does the DB schema look like?"
  options:
    - "One shared `base_entity` table with a discriminator column"
    - "A `base_entity` table plus two child tables joined by primary key"
    - "Two child tables plus a `base_entity` view that unions them"
    - "Only `orders` and `products`, each with its own id, created_at columns"
  answer: 3
  why: "`@MappedSuperclass` is Java-level inheritance only: its fields are copied into each subclass table, with no parent table. A shared table with a discriminator is `SINGLE_TABLE`; joining on the key is `JOINED`."
---

## Short answer

JPA has three **`@Inheritance`** strategies: **`SINGLE_TABLE`** (one shared table with a discriminator column), **`JOINED`** (one table per class, joined by primary key), **`TABLE_PER_CLASS`** (one full table per concrete class). **`@MappedSuperclass`** only shares fields: no table of its own, no polymorphic queries.

```mermaid
flowchart TD
  Q{"Need polymorphic queries?"} -->|"no, only reuse fields"| MS["@MappedSuperclass"]
  Q -->|"yes"| D{"Subclasses differ a lot?"}
  D -->|"little, a few columns"| S["SINGLE_TABLE"]
  D -->|"a lot, need NOT NULL"| J["JOINED"]
```

**3 points to say:**

1. **`SINGLE_TABLE`** (default): fastest, no joins, but subclass columns must be **nullable**.
2. **`JOINED`**: normalized, keeps `NOT NULL`, but reads need **joins**; `TABLE_PER_CLASS` uses `UNION ALL` and is rarely used.
3. **`@MappedSuperclass`** isn't an `@Inheritance` strategy: it is Java-level inheritance only, **no relationship in the DB**.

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

## Follow-up questions

- **What is a polymorphic query?** `select p from Payment p` returns every subclass.
- **Alternatives to inheritance?** Composition is often better; or one table with a JSON column for type-specific attributes.
- **Why can't TABLE_PER_CLASS use IDENTITY?** Ids must be unique across all subtables, but each table has its own auto increment.
- **Trap:** "`@MappedSuperclass` is an `@Inheritance` strategy." It is only Java-level inheritance with no DB relationship.
