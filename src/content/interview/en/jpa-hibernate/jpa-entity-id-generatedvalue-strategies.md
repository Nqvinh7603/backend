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

`@Entity` maps a class to a table, `@Id` marks the primary key, and `@GeneratedValue` picks how ids are made. MySQL uses `IDENTITY`, PostgreSQL uses `SEQUENCE`.

```mermaid
flowchart TD
  D{"Which database?"} -->|"MySQL"| I["IDENTITY<br/>AUTO_INCREMENT"]
  D -->|"PostgreSQL, Oracle"| S["SEQUENCE<br/>allocationSize = 50"]
  D -->|"made in the app"| U["UUID"]
```

**3 points to say:**

1. `IDENTITY` is simple but loses batch inserts.
2. `SEQUENCE` grabs 50 ids at a time by default.
3. `AUTO` on MySQL fakes a sequence with a table, slow.

## 1. `SEQUENCE` gets the id before the `INSERT`

On PostgreSQL, you create a `User` whose `id` is `null` and call `persist`. Hibernate asks the sequence for a number, puts it in `id`, and holds the `INSERT` until flush.

```java
@Entity @Table(name = "users")
public class User {
    @Id @GeneratedValue(strategy = GenerationType.SEQUENCE)
    private Long id;
    private String email;
    protected User() {}   // Hibernate needs a no-arg constructor
}
```

Since each request to the sequence covers 50 ids, saving 1,000 users takes about 20 of them, and the `INSERT` statements can be sent in batches.

## 2. Comparing `IDENTITY`, `SEQUENCE`, `UUID` and `AUTO`

| Strategy | Made where | Note |
|---|---|---|
| `IDENTITY` | DB, at INSERT | must INSERT at once to know the id, no batch |
| `SEQUENCE` | DB sequence, before INSERT | `allocationSize` must match `INCREMENT BY` |
| `UUID` | the application | 16 bytes; random UUIDs fragment the index |
| `AUTO` | Hibernate decides | numeric ids on MySQL use a `*_seq` table |

`AUTO` is the row that surprises people. MySQL has no sequences, so Hibernate 6 and later creates a counter table, and every request for ids competes for one row. Write `IDENTITY` explicitly to get `AUTO_INCREMENT`.

## 3. Why sequence ids have gaps

The app took 50 ids, used 2 and was restarted, so the other 48 are gone. A rolled-back transaction loses the numbers it took as well. This is harmless, because an id only has to be unique.

## Follow-up questions

- **`Long` or `long` for the id?** `Long`: `null` means a new entity, and Spring Data uses that to choose `persist` or `merge`.
- **Should ids appear in URLs?** Increasing ids let outsiders guess and count records; whichever kind you use, you still need authorization checks.
- **Trap:** Using the id as an invoice number. Accounting needs an unbroken series and ids will have gaps sooner or later; invoice numbers need their own counter.
