---
title: "When do you use @ManyToMany, and when do you promote the join table to its own entity?"
level: mid
access: pro
order: 330
subtopic: relationships
tags: [relationships, many-to-many, composite-key]
posts: [jpa-quan-he-va-persistence-context, jpa-anh-xa-e-learning-va-json]
related: [jpa-owning-side-mappedby, jpa-cascade-remove-vs-orphan-removal, jpa-entity-states-persist-merge]
quiz:
  question: "The student-course relationship must also store an enrollment date and a grade. How should it be mapped?"
  options:
    - "`@ManyToMany`, plus date and grade fields on `Student`"
    - "An `Enrollment` entity with two `@ManyToOne`s to `Student` and `Course`"
    - "`@ManyToMany` with a `@JoinTable` that declares two extra columns"
    - "Store date and grade as JSON inside `Course`"
  answer: 1
  why: "`@ManyToMany` only fits when the join table is just two foreign keys; it has no place for attributes of the link. With a date and grade, split it into a join entity."
---

## Short answer

**`@ManyToMany`** only fits when the join table is **just two foreign keys**. As soon as the link has **its own attributes** (enrollment date, status) or needs its own queries, turn it into a **join entity** such as `Enrollment` with two `@ManyToOne`.

```mermaid
flowchart TD
  Q{"Does the link have<br/>its own attributes?"} -->|"no, just 2 FKs"| M["@ManyToMany<br/>use a Set"]
  Q -->|"yes: date, status"| E["Enrollment entity<br/>two @ManyToOne"]
  E --> K{"Child tables reference<br/>the pair?"}
  K -->|"yes"| C["composite @EmbeddedId"]
  K -->|"no"| I["own id + UNIQUE pair"]
```

**3 points to say:**

1. With its own attributes, use a **join entity** with two `@ManyToOne`; that need comes very early, so many teams use it **by default**.
2. A **composite `@EmbeddedId`** lets child tables reference the pair (the `@Embeddable` needs `equals/hashCode`); a surrogate id needs `UNIQUE(student_id, course_id)`.
3. If you keep `@ManyToMany`, use **`Set`, not `List`**: removing one element from a `List` DELETEs all rows and re-INSERTs the rest.

## 1. How do you write a join entity?

```java
@Entity class Enrollment {
    @EmbeddedId private EnrollmentId id;                       // (studentId, courseId)
    @MapsId("studentId") @ManyToOne(fetch = LAZY) private Student student;
    @MapsId("courseId")  @ManyToOne(fetch = LAZY) private Course course;
    private Integer rating;
    @Enumerated(EnumType.STRING) private Status status;
    private Instant enrolledAt;
}
```

## 2. Composite key or its own id?

| Approach | Pros | Note |
|---|---|---|
| Composite `@EmbeddedId` | Child tables can reference the pair | The `@Embeddable` needs `equals/hashCode` |
| Surrogate id + `UNIQUE(student_id, course_id)` | Simple, single-column FKs | Pair constraints must be checked elsewhere |

A composite-key example: `lesson_progress` has an FK `(student_id, course_id)` to `enrollment` and an FK `(course_id, lesson_id)` to `lesson`. **The DB guarantees** progress is only recorded for enrolled courses, and only for lessons of that course.

## 3. Still using `@ManyToMany`: what should you watch?

Use a **`Set`**, not a `List`:

- **`List` (bag)**: removing one element makes Hibernate DELETE all of the parent's join rows and INSERT the rest again.
- **Fetching two bags at once** throws `MultipleBagFetchException`.
- **`Set`** DELETEs exactly one row, but needs stable `equals/hashCode`.

## Follow-up questions

- **Anything odd about `save()` with an `@EmbeddedId`?** The id is assigned, so Spring Data calls `merge` and issues an extra SELECT; use `Persistable`.
- **Cascade REMOVE on `@ManyToMany`?** Never; managing links through a join entity is clearer.
- **Counting students per course?** Query `Enrollment` with `GROUP BY`; don't load collections.
- **Trap:** "`@ManyToMany` is shorter, so it's better." It's hard to extend and generates inefficient SQL.
