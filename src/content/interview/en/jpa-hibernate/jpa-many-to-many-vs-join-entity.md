---
title: "When do you use @ManyToMany, and when do you promote the join table to its own entity?"
level: mid
access: pro
order: 80
tags: [relationships, many-to-many, composite-key]
posts: [jpa-quan-he-va-persistence-context, jpa-anh-xa-e-learning-va-json]
related: [jpa-owning-side-mappedby, jpa-cascade-remove-vs-orphan-removal, jpa-entity-states-persist-merge]
---

## Short answer

`@ManyToMany` only fits when the join table is purely two foreign keys and will never need more data. As soon as the link has its own attributes (enrolment date, rating, status) or needs its own queries/pagination, promote it to an entity such as `Enrollment` with two `@ManyToOne`s. That happens early in practice, so many teams default to a join entity.

## Deep dive

```java
@Entity class Enrollment {
    @EmbeddedId private EnrollmentId id;           // (studentId, courseId)
    @MapsId("studentId") @ManyToOne(fetch = LAZY) private Student student;
    @MapsId("courseId")  @ManyToOne(fetch = LAZY) private Course course;
    private Integer rating;
    @Enumerated(EnumType.STRING) private Status status;
    private Instant enrolledAt;
}
```

The key can be a composite `@EmbeddedId` (an `@Embeddable` implementing `equals/hashCode`) or a surrogate id plus `UNIQUE(student_id, course_id)`. A composite key lets child tables reference the pair: a `lesson_progress` table with an FK `(student_id, course_id)` to `enrollment` and an FK `(course_id, lesson_id)` to `lesson` makes the database guarantee progress is only recorded for enrolled courses and lessons that belong to that course.

If you keep `@ManyToMany`, use a `Set` rather than a `List`: with a `List` (bag), Hibernate removes one element by deleting all of the parent's rows in the join table and reinserting the rest; fetching two bags at once throws `MultipleBagFetchException`. A `Set` allows deleting exactly one row but needs stable `equals/hashCode`.

## Tips & follow-ups

- Follow-up: anything odd about saving an `@EmbeddedId` entity with `save()`? The id is assigned, so Spring Data calls `merge` and issues an extra SELECT.
- Senior angle: never cascade REMOVE on `@ManyToMany`; managing links through a join entity is clearer.
- **Common misconception:** `@ManyToMany` is shorter, so it's better. It's hard to extend and generates inefficient SQL.
