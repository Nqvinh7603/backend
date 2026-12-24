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

A **record** (since Java 16) is a class only for **carrying data that doesn't change**: declare the fields once and the compiler generates the rest.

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

## 1. What does a record generate?

Like a ready meal: declare `record Money(amount, currency)` and you get everything.

```java
record Money(BigDecimal amount, String currency) {
    Money {   // validate as soon as it is created
        if (amount.signum() < 0) throw new IllegalArgumentException("negative");
    }
}
new Money(BigDecimal.TEN, "VND").amount(); // getter is amount(), no get prefix
```

## 2. How does a record differ from a normal class?

| | Record | Normal class |
|---|---|---|
| Extends another class | No | Yes |
| Extra fields | No | Yes |
| Implements interfaces | Yes | Yes |

## 3. Why not use it as a JPA entity?

- Hibernate needs a no-arg constructor and creates subclasses (proxies); a record is `final`.
- An entity changes state all the time, a record does not.

## Follow-up questions

- **How do you make a list inside a record unchangeable?** Use `List.copyOf` in the constructor.
- **Can Jackson read records?** Yes, since Jackson 2.12.
- **Trap:** "A record is just shorter syntax." It also lets you take data apart in pattern matching (`switch`).
