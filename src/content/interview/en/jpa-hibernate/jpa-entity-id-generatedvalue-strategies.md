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
---

## Short answer

**`@Entity`** maps a class to a table, **`@Id`** marks the primary key, **`@GeneratedValue`** picks how the id is generated: **`IDENTITY`**, **`SEQUENCE`**, **`UUID`** or **`AUTO`**. In practice: MySQL uses `IDENTITY`, PostgreSQL uses `SEQUENCE`, and **don't leave `AUTO`** on MySQL.

```mermaid
flowchart TD
  D{"Where is the id made?"} -->|"MySQL"| I["IDENTITY<br/>AUTO_INCREMENT"]
  D -->|"PostgreSQL, Oracle"| S["SEQUENCE<br/>allocationSize = 50"]
  D -->|"app, distributed"| U["UUID"]
  I --> N["INSERT immediately<br/>no batch insert"]
  S --> B["batch insert still works"]
```

**3 points to say:**

1. **`IDENTITY`** is simple but must INSERT right away to learn the id, so it **disables JDBC batch insert**.
2. **`SEQUENCE` + `allocationSize`** is fastest on PostgreSQL/Oracle: one DB call hands out 50 ids.
3. **No `AUTO` on MySQL**: Hibernate 6 emulates the sequence with a `*_seq` **table**, slower and prone to contention.

## 1. What does a minimal entity look like?

```java
@Entity
@Table(name = "users")
public class User {
    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "users_seq")
    @SequenceGenerator(name = "users_seq", sequenceName = "users_id_seq", allocationSize = 50)
    private Long id;
    private String email;
    protected User() {}                 // Hibernate needs a no-arg constructor
}
```

## 2. How do the strategies differ?

| Strategy | Where the id comes from | Fits | Note |
|---|---|---|---|
| `IDENTITY` | The DB, at INSERT | MySQL `AUTO_INCREMENT`, PostgreSQL `GENERATED AS IDENTITY` | Must INSERT immediately to learn the id, **loses JDBC batch insert** |
| `SEQUENCE` | A DB sequence, before INSERT | PostgreSQL, Oracle | `allocationSize = 50`: one DB call fetches 50 ids |
| `UUID` | The application | Distributed id generation, hides row counts | 16 bytes; random UUIDs fragment the index |
| `AUTO` | Hibernate decides | Experiments | Numeric ids get SEQUENCE; MySQL has no sequences so it's emulated with a **table** |

## 3. Why not leave `AUTO` on MySQL?

Since Hibernate 6, `AUTO` with a numeric id means a sequence. MySQL has no sequences, so Hibernate creates a `users_seq` table and every id fetch reads and updates that table **in a separate transaction**, with locking. It's slower and more contended than `AUTO_INCREMENT`. Write `IDENTITY` explicitly.

## 4. What traps does `allocationSize` have?

- **It must match the sequence's `INCREMENT BY`** in the DB. JPA defaults to 50; hand-made sequences usually increment by 1, and the mismatch can produce **duplicate ids** or a startup error when schema validation is on.
- **Gaps in ids** (1, 2, 51, 52…) after a restart: normal; don't use ids as a gapless counter.

## Follow-up questions

- **`Long` or `long` for the id?** `Long`: `null` means a new entity, and Spring Data uses that to choose `persist` or `merge`.
- **Assigning ids yourself (e.g. a pre-generated UUID) makes `save()` odd?** Spring Data sees a non-null id and calls `merge`, which adds a SELECT; implement `Persistable` or use a `@Version` field.
- **Should ids appear in URLs?** Sequential ids let people guess and count records; still check authorization, and consider a separate public code.
- **Trap:** "DB-generated ids are always consecutive." Rollbacks, restarts and sequence caching all leave gaps.
