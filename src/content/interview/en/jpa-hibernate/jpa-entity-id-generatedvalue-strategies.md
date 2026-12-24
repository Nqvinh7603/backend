---
title: "What are @Entity, @Id and @GeneratedValue for? Should you pick IDENTITY, SEQUENCE, UUID or AUTO?"
level: junior
access: free
order: 120
subtopic: setup-mapping
tags: [entity, primary-key, id-generation]
posts: [orm-va-jpa, jpa-quan-he-va-persistence-context]
related: [jpa-batch-insert-identity-generation, uuid-vs-auto-increment-primary-key, jpa-entity-equals-hashcode]
quiz:
  question: "A Hibernate 6 app on MySQL leaves `@GeneratedValue` at its default (`AUTO`). How are ids generated?"
  options:
    - "Through `AUTO_INCREMENT`, exactly like `IDENTITY`"
    - "Through UUIDs generated on the Java side"
    - "Through a `*_seq` table emulating a sequence, slow and contended"
    - "Through MySQL's native sequences"
  answer: 2
  why: "MySQL has no sequences, so with `AUTO` Hibernate 6 emulates one with a `*_seq` table. To get `AUTO_INCREMENT` you must say `IDENTITY` explicitly."
  wrong:
    - "`AUTO` on MySQL does not pick `AUTO_INCREMENT`; to get it you must write `IDENTITY` explicitly."
    - "`AUTO` picks UUID only when the id field is of type `UUID`. For numeric ids it goes the sequence way."
    - "MySQL has no sequences, so Hibernate has to emulate one with a table."
---

## Short answer

**`@Entity`** maps a class to a table, **`@Id`** marks the primary key, **`@GeneratedValue`** picks how ids are made. MySQL uses **`IDENTITY`**, PostgreSQL uses **`SEQUENCE`**; **never leave `AUTO` on MySQL**.

```mermaid
flowchart TD
  D{"Which database?"} -->|"MySQL"| I["IDENTITY<br/>AUTO_INCREMENT"]
  D -->|"PostgreSQL, Oracle"| S["SEQUENCE<br/>allocationSize = 50"]
  D -->|"made in the app"| U["UUID"]
```

**3 points to say:**

1. `IDENTITY` is simple but loses batch inserts.
2. `SEQUENCE` grabs 50 ids at once, the fastest.
3. `AUTO` on MySQL fakes a sequence with a table, slow.

## 1. What does a minimal entity look like?

Like the ticket machine at a bank: `@Id` is the number, `@GeneratedValue` is the machine handing them out.

```java
@Entity @Table(name = "users")
public class User {
    @Id @GeneratedValue(strategy = GenerationType.SEQUENCE)
    private Long id;
    private String email;
    protected User() {}   // Hibernate needs a no-arg constructor
}
```

## 2. How do the id strategies differ?

| Strategy | Made where | Note |
|---|---|---|
| `IDENTITY` | DB, at INSERT | must INSERT at once to know the id, no batch |
| `SEQUENCE` | DB sequence, before INSERT | `allocationSize` must match `INCREMENT BY` |
| `UUID` | the application | 16 bytes; random UUIDs fragment the index |
| `AUTO` | Hibernate decides | MySQL has no sequence, so it uses a `*_seq` table |

## 3. Are gaps in ids (1, 2, 51…) a problem?

No. Restarts, rollbacks and pre-allocating 50 ids all leave gaps. Never use the id as a continuous counter.

## Follow-up questions

- **`Long` or `long` for the id?** `Long`: `null` means a new entity, and Spring Data uses that to choose `persist` or `merge`.
- **Should ids appear in URLs?** Increasing ids let outsiders guess and count records; you still need authorization checks.
- **Trap:** "DB-generated ids are always continuous." Rollbacks and restarts both leave gaps.
