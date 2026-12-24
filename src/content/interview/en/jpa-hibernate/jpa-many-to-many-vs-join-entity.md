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
  wrong:
    - "Date and grade belong to each student and course pair. On `Student`, a student would have only one date and one grade."
    - "`@JoinTable` only declares the table name and the two foreign key columns; extra columns cannot be mapped to Java fields."
    - "A `Course` has many students, so that JSON would hold a whole list: no foreign keys, hard to query, hard to update one grade."
---

## Short answer

**`@ManyToMany`** fits only when the join table holds **just two foreign keys**. Once the link has **its own data** (enrolment date, grade, status), split it into a **join entity** such as `Enrollment` with two `@ManyToOne`.

```mermaid
flowchart TD
  Q{"Does the link<br/>carry its own data?"} -->|"no, just 2 keys"| M["@ManyToMany<br/>use Set"]
  Q -->|"yes: date, grade"| E["Enrollment entity<br/>two @ManyToOne"]
```

**3 points to say:**

1. Own attributes mean a join entity.
2. Many teams start with a join entity from day one.
3. If you keep `@ManyToMany`, use `Set`, not `List`.

## 1. How do you write the join entity?

Like an enrolment form: it does not just link a student to a course, it also records the date and the grade.

```java
@Entity class Enrollment {
    @Id @GeneratedValue Long id;
    @ManyToOne(fetch = LAZY) Student student;
    @ManyToOne(fetch = LAZY) Course course;
    Instant enrolledAt; Integer grade;
}
```

Add `UNIQUE(student_id, course_id)` so a student cannot enrol twice, or use a composite `@EmbeddedId` key.

## 2. Why should `@ManyToMany` use `Set`?

- `List`: removing one element makes Hibernate delete all the parent's rows in the join table and reinsert the rest.
- `Set`: deletes exactly one row, but needs stable `equals/hashCode`.

## 3. How do you count students per course?

Query `Enrollment` with `GROUP BY course` instead of loading whole collections into memory.

## Follow-up questions

- **Cascade REMOVE on `@ManyToMany`?** Never: deleting one student could delete the course too.
- **What is odd about `save()` with a composite key?** The id is already set, so Spring Data runs an extra SELECT; use `Persistable`.
- **Trap:** "`@ManyToMany` is shorter, so it is better." It is hard to extend and produces poor SQL.
