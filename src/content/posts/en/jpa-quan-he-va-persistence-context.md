---
title: "ORM and JPA: entity relationships, owning sides and mappedBy"
description: "Deleting one teacher also deleted 12 courses and 3,400 enrolments. From that incident we get to the foreign key column, mappedBy, cascades, and how to map 1-1, 1-n and n-n relationships in JPA."
date: 2026-11-17
area: database
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [jpa, entity-relationships, mapped-by, owning-side, cascade, many-to-many]
---

> **ORM and JPA** series: [1. Entities and repositories](/en/posts/orm-va-jpa) · **2. Entity relationships** · [3. The E-Learning schema, DTOs, JSON](/en/posts/jpa-anh-xa-e-learning-va-json) · [4. Persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1) · [5. JPQL, @Transactional, locking](/en/posts/orm-va-jpa-phan-2)

:::summary
In the database, a relationship is just a foreign key column in one table. Only the entity that holds the column can write it; the `mappedBy` side is for reading, so adding a child means setting both directions. Cascading deletes and `orphanRemoval` belong only where a child can't exist without its parent, like the lines of an order.
:::

::::sheet
### Foreign key location by relationship type
A **foreign key** (FK) is a column that points at another table's primary key (PK). The relationship type decides which table holds it.

| Relationship | FK lives in | Note |
| --- | --- | --- |
| 1-1 | The dependent table | Add `UNIQUE` |
| 1-n | The "many" side | Each course stores `teacher_id` |
| n-n | A join table | Two FK columns |

### The owning side writes the foreign key, mappedBy only reads
The **owning side** declares `@JoinColumn` or `@JoinTable`, and Hibernate uses only that side to write the FK. The side with **`mappedBy`** is the inverse side, used only for reading.

```mermaid
flowchart TD
  T["Teacher: @OneToMany(mappedBy)"] -.->|"navigation only"| C["Course: @ManyToOne + @JoinColumn"]
  C -->|"Hibernate writes"| F["Column teacher_id"]
```

### An addCourse method that sets both sides
If you add only to the `mappedBy` list, the FK stays `null`. Write one method that sets both sides together.

```java
@OneToMany(mappedBy = "teacher",
    cascade = {PERSIST, MERGE})
private List<Course> courses = new ArrayList<>();

public void addCourse(Course c) {
    courses.add(c);
    c.setTeacher(this); // write the owning side
}
```

### Many-to-many with @ManyToMany and Set
The owning side declares `@ManyToMany` and `@JoinTable`, and the other side declares `mappedBy`. The field is a `Set`.

- With a `List`, removing one row deletes and reinserts them all
- A join table with extra columns becomes an `Enrollment` entity
- Never cascade `ALL` on `@ManyToMany`

### Cascade REMOVE and orphanRemoval
`REMOVE` deletes children with their parent, and **`orphanRemoval`** deletes a child taken out of the collection. Use them only when a child can't exist without its parent.

- One-way `@OneToMany` without `@JoinColumn` creates an extra table
- The inverse side of `@OneToOne` can't be lazy
- `@MapsId` lets the profile share the user's PK

### Remember
- The FK is on the "many" side, and a 1-1 adds `UNIQUE`.
- The owning side holds the FK, and `mappedBy` marks the inverse side.
- Keep every relationship LAZY and load what you need in the query.
- `@ManyToMany` uses a `Set`.
### Interview points
- What is `mappedBy` for? → It marks the inverse side and names the field on the owning side.
- How do REMOVE and orphanRemoval differ? → REMOVE deletes children with the parent, orphanRemoval when they leave the collection.
- Why does an inverse `@OneToOne` load eagerly? → Its table has no FK, so only a query can tell if it is null.
### Common mistakes
- Adding only to the `mappedBy` list, so the FK is saved as `null`.
- Using a `List` for `@ManyToMany`, so the join table is wiped and refilled.
- Cascading `ALL` on a relationship that isn't composition.
::::

A teacher leaves and an admin deletes the account; `DELETE /teachers/7` returns 204. A little later students call to ask where their courses went: the database has lost 12 courses and 3,400 enrolments. No line of code deletes a course. The cause is `cascade = CascadeType.ALL` on the `Teacher` entity, copied from some example.

## @ManyToOne holds the foreign key, mappedBy only reads

**Hibernate writes the foreign key only from the side with `@JoinColumn`. Adding to the `mappedBy` list does not change `teacher_id`.**

```mermaid
flowchart LR
  C["Course.teacher<br/>@ManyToOne"] -->|"Hibernate writes"| F[("courses.teacher_id")]
  T["Teacher.courses<br/>mappedBy"] -.->|"read only"| F
```

| End | Role |
| --- | --- |
| `Course.teacher`, with `@JoinColumn` | Owning side, writes the column `courses.teacher_id` |
| `Teacher.courses`, with `mappedBy = "teacher"` | Only for reading; the `teacher` field on `Course` manages the column |

```java
@Entity
public class Course {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)   // EAGER by default: make it LAZY
    @JoinColumn(name = "teacher_id", nullable = false)     // owning side: holds the FK
    private Teacher teacher;
}

@Entity
public class Teacher {
    @OneToMany(mappedBy = "teacher",                       // field name, not column name
               cascade = {CascadeType.PERSIST, CascadeType.MERGE})  // no REMOVE
    private List<Course> courses = new ArrayList<>();

    public void addCourse(Course c) {
        courses.add(c);
        c.setTeacher(this);                                // writes the owning side, or the FK stays null
    }
}
```

Call `teacher.getCourses().add(c)` directly and memory looks right, while the saved `teacher_id` is still empty. `addCourse` sets both ends, so nobody has to remember.

Start with just the `@ManyToOne`, and write a paged query when you need the list. Add the collection only for a handful of children, never for tens of thousands.

## CascadeType.ALL deletes child entities with their parent

**Cascade deletes only when a child means nothing without its parent. Students still take a course after its teacher has left.**

| Relationship | What to declare |
| --- | --- |
| `Order` and `OrderLine` | `cascade = ALL`, plus `orphanRemoval = true` so that removing a line from `order.getLines()` deletes it from the table |
| `Teacher` and `Course` | Only `PERSIST` and `MERGE` |

`ALL` includes remove. Hibernate deletes the children row by row, then the parent, so the foreign key raises no error and nothing warns you.

Add `ON DELETE RESTRICT` to important foreign keys. It can't stop Hibernate once the children are gone, but it does stop a hand-written `DELETE` that forgot about them.

## 1-1 relationships use @MapsId, n-n relationships use a Set

**Share the primary key with `@MapsId` for 1-1, use a `Set` for n-n, and make the join table an entity once it needs more columns.**

| Relationship | How to declare it | Why |
| --- | --- | --- |
| `UserProfile` and `User` | `@MapsId`, no opposite end on `User` unless needed | The `User` table can't tell whether a profile exists, so every load runs an extra query, even with LAZY |
| Courses and tags | `Set`, no cascading deletes | With a `List`, removing one tag deletes all join rows and inserts the rest again. Other courses still use the tag |
| Join table with more columns, such as enrolment date or score | An `Enrollment` entity with two `@ManyToOne`s | If it looks likely to grow, start this way; changing later is far more work |

## Exercises

### Exercise 1: Find the mappedBy bug in a course import method

An AI wrote this method and noted "cascade PERSIST takes care of saving the courses". The test counts `teacher.getCourses().size()`, sees 3 and passes. Find the bug, write a test that fails because of it, then fix it.

```java
@Transactional
public void importCourses(long teacherId, List<String> titles) {
    Teacher t = teacherRepository.findById(teacherId).orElseThrow();
    for (String title : titles) {
        t.getCourses().add(new Course(title));   // Teacher.courses has mappedBy = "teacher"
    }
}
```

::::deep[Solution to Exercise 1]
The courses are added only to the `mappedBy` side. Cascade `PERSIST` still saves the new rows, but nobody set `teacher`, so `teacher_id` is `null`. If the mapping or the column says NOT NULL, you get an error on flush. If not, the courses are saved without a teacher and nobody notices.

The test passes because it reads the list in memory. Call `flush()` and `clear()`, then query `courses` by `teacher_id`.

Fix it with `t.addCourse(new Course(title))`, and make the column NOT NULL in the migration so the next mistake shows up at once.
::::

### Exercise 2: Handle data loss caused by a cascading delete

Back to the incident at the top. The SQL log has `delete from enrollments` 3,400 times, `delete from courses` 12 times and `delete from teachers` once. The diff that just went out only added `cascade = CascadeType.ALL` on `Teacher.courses`. Why did the enrolments go too, what do you do in the first 15 minutes, and what is the real fix afterwards?

::::deep[Solution to Exercise 2]
`Course.enrollments` already had `cascade = ALL`. Nobody deleted courses before, so it never did any harm. The new diff added a cascade one level up, so the delete went from teacher to course to enrolment.

First, switch the delete button off, with a feature flag or by rolling the deploy back, so nobody presses it again. Then restore a backup (or use point-in-time recovery) into a temporary schema and copy back exactly the rows that were lost. Don't restore over the whole database, because new data has arrived since then.

The real fix: `Teacher.courses` cascades only `PERSIST` and `MERGE`, and `Course.enrollments` gets a second look too. When a teacher leaves, mark the account inactive and hand the courses to someone else. Add `ON DELETE RESTRICT` to the foreign keys, and a test asserting that deleting a teacher who still has courses fails.
::::

## Useful phrases for interviews

- "The owning side is the one with the foreign key; mappedBy just marks the inverse side for navigation."
- "I default every association to LAZY and decide what to fetch per use case."
- "I'd rather not cascade removals here, because deleting a teacher shouldn't wipe out course history."
- "Since the profile shares the user's primary key through @MapsId, there's no extra column or index to maintain."
- "As soon as the join table needed a rating column, we promoted it to an entity with two many-to-one associations."
- "A unidirectional many-to-one is usually all you need; I add the collection side only when navigation really needs it."
- "Cascade ALL with orphan removal only makes sense for true composition, like an order and its lines."
- "I use a Set for many-to-many, otherwise Hibernate rewrites the whole join table on every removal."
