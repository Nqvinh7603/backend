---
title: "When do you use @ManyToMany, and when do you promote the join table to its own entity?"
level: mid
access: pro
order: 330
subtopic: relationships
tags: [relationships, many-to-many, composite-key]
posts: [jpa-quan-he-va-persistence-context, jpa-anh-xa-e-learning-va-json]
related: [jpa-owning-side-mappedby, jpa-cascade-remove-vs-orphan-removal, jpa-entity-states-persist-merge]
---

## Short answer

**`@ManyToMany`** only fits when the join table is **purely two foreign keys** and will never need more data. As soon as the link has **its own attributes** (enrollment date, rating, status) or needs its own queries and pagination, promote it to a **join entity** such as `Enrollment` with two `@ManyToOne`s. That moment comes early, so many teams default to a join entity.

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

## Summary

- `@ManyToMany` only for pure two-FK join tables.
- Own attributes: a join entity with two `@ManyToOne`s.
- A composite key allows pair-based FKs in child tables.
- If you use `@ManyToMany`: `Set`, not `List`.

## Follow-up questions

- **Anything odd about `save()` with an `@EmbeddedId`?** The id is assigned, so Spring Data calls `merge` and issues an extra SELECT; use `Persistable`.
- **Cascade REMOVE on `@ManyToMany`?** Never; managing links through a join entity is clearer.
- **Counting students per course?** Query `Enrollment` with `GROUP BY`; don't load collections.
- **Trap:** "`@ManyToMany` is shorter, so it's better." It's hard to extend and generates inefficient SQL.
