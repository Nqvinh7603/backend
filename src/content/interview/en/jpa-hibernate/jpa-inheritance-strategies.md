---
title: "What inheritance strategies does JPA offer, and how does @MappedSuperclass differ?"
level: mid
access: pro
order: 340
subtopic: relationships
tier: extended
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
  wrong:
    - "A shared table with a discriminator is the `SINGLE_TABLE` strategy of `@Inheritance`. `@MappedSuperclass` creates no table for the parent."
    - "A parent table plus child tables joined by primary key is the `JOINED` strategy. Here the parent is not an entity, so it has no table."
    - "Hibernate creates no view; `BaseEntity` exists only in Java, and its fields are copied into each subclass table."
---

## Short answer

JPA has three ways to store inheritance: **`SINGLE_TABLE`** (one shared table), **`JOINED`** (one table per class, joined by primary key), **`TABLE_PER_CLASS`**. **`@MappedSuperclass`** only shares fields and has **no parent table**.

```mermaid
flowchart TD
  Q{"Query all kinds at once?"} -->|"no, just share fields"| MS["@MappedSuperclass"]
  Q -->|"yes"| D{"Subclasses differ a lot?"}
  D -->|"a few columns"| S["SINGLE_TABLE"]
  D -->|"a lot, need NOT NULL"| J["JOINED"]
```

**3 points to say:**

1. `SINGLE_TABLE` is fastest, but subclass columns must allow null.
2. `JOINED` is stricter, but reads need joins.
3. `@MappedSuperclass` is only Java inheritance.

## 1. How do the three compare?

Like a filing cabinet: one drawer for every kind of paper (`SINGLE_TABLE`), or one drawer per kind linked by a number (`JOINED`).

| Strategy | Pro | Con |
|---|---|---|
| `SINGLE_TABLE` | no joins, fast | subclass columns nullable, wide table |
| `JOINED` | keeps `NOT NULL` | reads need joins |
| `TABLE_PER_CLASS` | independent tables | shared queries use `UNION ALL`, rarely used |

## 2. How do you write `SINGLE_TABLE`?

```java
@Entity @Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "type")
abstract class Payment { @Id Long id; BigDecimal amount; }

@Entity @DiscriminatorValue("CARD")
class CardPayment extends Payment { String last4; }   // rows with type = 'CARD'
```

## 3. When do you use `@MappedSuperclass`?

When you just want to share fields such as `id` and `createdAt` across entities. Each child table has those columns itself; you cannot query "all of them" through the parent.

## Follow-up questions

- **What is a polymorphic query?** `select p from Payment p` returns every subclass.
- **Is there an option besides inheritance?** Composition, or one table with a JSON column for per-type attributes.
- **Trap:** "`@MappedSuperclass` is an inheritance strategy." It creates no relationship in the database at all.
