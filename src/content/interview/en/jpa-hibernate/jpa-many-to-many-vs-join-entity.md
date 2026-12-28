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

`@ManyToMany` fits only when the join table holds exactly two foreign keys. Once the link has its own data, such as a date or a grade, make it a join entity, for example `Enrollment`.

```mermaid
flowchart TD
  Q{"Does the link<br/>carry its own data?"} -->|"no, just 2 keys"| M["@ManyToMany<br/>use Set"]
  Q -->|"yes: date, grade"| E["Enrollment entity<br/>two @ManyToOne"]
```

**3 points to say:**

1. Own attributes mean a join entity.
2. Many teams start with a join entity from day one.
3. If you keep `@ManyToMany`, use `Set`, not `List`.

## 1. A join table with extra columns becomes an entity

At first the join table has only `student_id` and `course_id`, and `@ManyToMany` handles it all. Then comes a request to store the enrollment date and the grade. Both belong to a student and course pair, so neither `Student` nor `Course` is the right home, and `@JoinTable` cannot map extra columns to Java fields. The join table has to become an entity:

```java
@Entity class Enrollment {
    @Id @GeneratedValue Long id;
    @ManyToOne(fetch = LAZY) Student student;
    @ManyToOne(fetch = LAZY) Course course;
    Instant enrolledAt; Integer grade;
}
```

Remember `UNIQUE(student_id, course_id)`, or one person can enroll in the same course twice. A composite `@EmbeddedId` key prevents that too.

With the entity in place, counting students per course is one `GROUP BY` on `Enrollment`, with no collection to load.

## 2. `@ManyToMany` with a `List` deletes and reinserts rows

A student takes 5 courses, mapped as `@ManyToMany List<Course>`. Remove one from the list and the SQL log shows a DELETE wiping all 5 of that student's rows, followed by 4 INSERTs putting the rest back. A `List` without an order column gives Hibernate no way to tell which row matches which element.

Declare `Set<Course>` and it becomes a single DELETE for a single row. In return `Course` needs a stable `equals` and `hashCode` that don't change after saving.

## Follow-up questions

- **Can you use cascade REMOVE on `@ManyToMany`?** No. Deleting one student could delete courses that others are still taking.
- **What is odd about `save()` with a composite key?** The id is already set, so Spring Data takes it for an existing row and runs an extra SELECT; `Persistable` fixes that.
- **Trap:** Picking `@ManyToMany` because it saves a few lines. The day you need one more column, every call to `student.getCourses()` has to change.
