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

`SINGLE_TABLE` keeps all subclasses in one table. `JOINED` gives each class its own table, linked by primary key. `TABLE_PER_CLASS` uses independent tables. `@MappedSuperclass` only shares fields.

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

## 1. `SINGLE_TABLE` stores every payment type in one table

The query `select p from Payment p` has to return card payments and bank transfers alike. With `SINGLE_TABLE`, Hibernate reads a single table and looks at the `type` column to decide which class to create:

```java
@Entity @Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "type")
abstract class Payment { @Id Long id; BigDecimal amount; }

@Entity @DiscriminatorValue("CARD")
class CardPayment extends Payment { String last4; }   // rows with type = 'CARD'
```

A bank transfer row has no `last4`, so that column can't be `NOT NULL`. When subclasses add only a few columns, pick this one, because reads need no join.

## 2. `JOINED` keeps `NOT NULL` at the cost of joins

Each subclass has a table with its own columns, sharing the primary key of the `payment` table. `last4` lives in `card_payment`, so it can be `NOT NULL`. In return, reading a `CardPayment` joins two tables, and reading every `Payment` joins all the subclass tables. Choose `JOINED` when subclasses differ a lot and the DB has to enforce strict constraints.

`TABLE_PER_CLASS` is rarely used: each subclass table holds all the columns, and fetching every `Payment` means a `UNION ALL` across them.

## 3. `@MappedSuperclass` creates no parent table

`BaseEntity` has `id` and `createdAt`, and `Order` and `Product` extend it. The DB has only `orders` and `products`, each with those two columns. `BaseEntity` isn't an entity, so you can't query everything through it. Use it when all you want is to reuse fields.

## Follow-up questions

- **What is a polymorphic query?** `select p from Payment p` returns every subclass.
- **Is there an option besides inheritance?** Composition, or one table with a JSON column for per-type attributes.
- **Trap:** Make `Payment` a `@MappedSuperclass`, then find you need a `@ManyToOne Payment`, and it can't be mapped: the parent has no table to point to.
