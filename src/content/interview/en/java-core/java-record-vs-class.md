---
title: "What is a record, how does it differ from a normal class, and can it be a JPA entity?"
level: junior
access: pro
order: 440
subtopic: classes-enums-records
tags: [record, java-17, jpa]
posts: [java-17-21-record-sealed-pattern-matching]
related: [sealed-interface-pattern-matching-switch, java-8-to-21-upgrade]
quiz:
  question: "Why should a record not be used as a JPA entity?"
  options:
    - "Records do not generate `equals`/`hashCode`, so Hibernate mixes up entities"
    - "Records cannot hold `String` or `List` fields"
    - "Records only exist since Java 21, so Hibernate 6 cannot handle them"
    - "Records are `final`, immutable and lack the no-arg constructor Hibernate needs"
  answer: 3
  why: "A record is a `final` class with `final` fields and no no-arg constructor, which clashes with how Hibernate builds proxies and updates state. Records still fit DTOs and projections well."
  wrong:
    - "Records generate `equals`, `hashCode` and `toString` from all their components."
    - "A record component can be of any type, `String` and `List` included."
    - "Records have been final since Java 16, and Hibernate works fine with them for DTOs and projections."
---

## Short answer

A record (since Java 16) is a class made for carrying data that doesn't change. You declare the fields once and the compiler writes the rest.

```mermaid
flowchart TD
  R["record Money(amount, currency)"] --> F["private final fields"]
  R --> C["canonical constructor<br/>accessor amount()"]
  R --> Q["equals, hashCode, toString"]
  R -->|"use as"| D["DTO, projection, value object"]
  R -.->|"not as"| J["JPA entity"]
```

**3 points to say:**

1. It generates the constructor, getters, `equals`, `hashCode`, `toString`.
2. Great as a DTO, not as a JPA entity.
3. Only shallowly immutable: a list inside can still change.

## 1. A record generates the constructor, getters, `equals`, `hashCode`

Written by hand as a normal class, `Money` needs two fields, a constructor, two getters, `equals`, `hashCode` and `toString`. Add a third field and you touch nearly all of it, and nothing warns you if you forget `equals`. A record puts everything in the declaration:

```java
record Money(BigDecimal amount, String currency) {
    Money {   // validate as soon as it is created
        if (amount.signum() < 0) throw new IllegalArgumentException("negative");
    }
}
new Money(BigDecimal.TEN, "VND").amount(); // getter is amount(), no get prefix
```

The `Money { ... }` block is a compact constructor. It runs before the fields are set, so a negative `Money` can't be created.

## 2. When to use a normal class instead of a record

A record can't extend another class, and it has no fields beyond the ones in its declaration (except `static`). If you need either of those, or data that changes over time, write a class. For requests, responses and query results, go with a record. It can still implement interfaces and have its own methods.

## 3. Why a record can't be a JPA entity

Hibernate creates an entity through a no-arg constructor and then fills in the fields. For lazy loading it also generates a subclass as a proxy. A record has no empty constructor by default, its fields are `final` and so is the class, so it fails at every one of those steps. Keep the entity a normal class and hand data out as records.

## Follow-up questions

- **How do you make a list inside a record unchangeable?** Call `List.copyOf` in the compact constructor.
- **Can Jackson read records?** Yes, since Jackson 2.12.
- **Where else are records handy?** In a `switch` since Java 21: `case Money(var amount, var currency)` pulls both fields into variables.
- **Trap:** A record's `equals` calls `equals` on each field. `BigDecimal` treats `10` and `10.0` as different, so two `Money` objects with the same amount may not be equal.
