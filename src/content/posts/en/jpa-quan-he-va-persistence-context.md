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
### Where the FK goes
A Java relationship must match a **foreign key** (FK, a column pointing at another table's PK) in the DB. The relationship type decides where the FK lives.

| Relationship | FK lives in | Note |
| --- | --- | --- |
| 1-1 | The dependent table | Add `UNIQUE` |
| 1-n | The "many" side | Each course stores `teacher_id` |
| n-n | A join table | Two FK columns |

### Owning side and mappedBy
The **owning side** holds the FK (`@JoinColumn`, `@JoinTable`); Hibernate only looks there to write the column. The side with **`mappedBy`** is the inverse side, for navigation only. It's often described backwards.

```mermaid
flowchart TD
  T["Teacher: @OneToMany(mappedBy)"] -.->|"navigation only"| C["Course: @ManyToOne + @JoinColumn"]
  C -->|"Hibernate writes"| F["Column teacher_id"]
```

### A helper that writes both sides
Changing only the `mappedBy` side leaves the FK **`null`**. Write a helper that updates both sides, and keep every relationship **LAZY**.

```java
@OneToMany(mappedBy = "teacher",
    cascade = {PERSIST, MERGE})
private List<Course> courses = new ArrayList<>();

public void addCourse(Course c) {
    courses.add(c);
    c.setTeacher(this); // write the owning side
}
```

### Many-to-many
The owning side has `@ManyToMany` + `@JoinTable`, the other side `mappedBy`. Use a **`Set`**, no cascading deletes; need an extra column, split out a **join entity**.

- An unordered `List` is a "bag": delete one, reinsert all
- Extra column like enrollment date: an `Enrollment` entity
- Never cascade `ALL` on `@ManyToMany`

### Cascades and mapping traps
Cascade `ALL`/**`orphanRemoval`** only for true composition (a child can't live without its parent). `REMOVE` deletes children with the parent; `orphanRemoval` when removed from the collection.

- One-way `@OneToMany` without `@JoinColumn`: an extra table
- The inverse side of `@OneToOne` can't be lazy
- `@MapsId`: the profile shares the user's PK

### Remember
- FK on the "many" side; 1-1 adds `UNIQUE`.
- The owning side holds the FK; `mappedBy` is the inverse.
- Keep every relationship LAZY, fetch on purpose.
- `@ManyToMany` uses a `Set`.
### Interview points
- What is `mappedBy` for? → Marks the inverse side, names the other field.
- REMOVE vs orphanRemoval? → REMOVE follows the parent; orphanRemoval on collection removal.
- Why does inverse `@OneToOne` load eagerly? → No FK; must query to know if null.
### Common mistakes
- Adding only to the `mappedBy` list, so the FK is saved as `null`.
- Using a `List` for `@ManyToMany`, so the join table is wiped and refilled.
- Cascading `ALL` on a relationship that isn't composition.
::::

A teacher leaves the company and an admin deletes the account. `DELETE /teachers/7` returns 204, nice and clean. A little later students call to ask where their courses went. The database has lost 12 courses and 3,400 enrolments.

Search the code and no line deletes a course. The culprit is `cascade = CascadeType.ALL` on the `Teacher` entity, copied from some example. To avoid it you have to know how Hibernate looks at a relationship between two tables, and that starts with a single column.

## The teacher_id column lives in courses

One teacher has many courses. The database records that with a `teacher_id` column in the `courses` table; the `teachers` table holds nothing about it. On the Java side there are two ends: `course.getTeacher()` and `teacher.getCourses()`. Both talk about the same column, so Hibernate listens to only one of them.

```mermaid
flowchart LR
  C["Course.teacher<br/>@ManyToOne"] -->|"Hibernate writes"| F[("courses.teacher_id")]
  T["Teacher.courses<br/>mappedBy"] -.->|"read only"| F
```

The end it listens to is called the owning side, where you put `@JoinColumn`. The other end declares `mappedBy`, which means "that field over there takes care of the column, I'm only looking". Think of a vehicle registration and the owner's notebook: write one more car into the notebook and the registration still carries the old name.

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

`addCourse` exists because of that notebook. Call `teacher.getCourses().add(c)` directly and everything looks right in memory, while the saved `teacher_id` is still empty. With `addCourse`, nobody has to remember to set two places.

Often you don't need the `courses` end at all. I start with just the `@ManyToOne` and write a paged query for the screen that lists courses. If a teacher has a handful of courses, adding the collection is convenient; if there can be tens of thousands of children, leave it out.

## Deleting the parent takes the children along

`cascade` says that whatever you do to the parent is also done to the children: save, merge, remove. `ALL` includes remove. Hibernate deletes the children first, row by row, and then the parent, so the foreign key never complains and everything goes through quietly.

Before typing `ALL`, ask what a child still means once its parent is gone. An order line without an order means nothing, so `cascade = ALL` suits `Order` and `OrderLine`. Add `orphanRemoval = true` and taking a line out of `order.getLines()` deletes it from the table. Courses are different: the teacher has left, and the students are still studying. A relationship like that should only cascade `PERSIST` and `MERGE`, as in the code above.

I also like the database to hold one more latch, with `ON DELETE RESTRICT` on the important foreign keys. It can't stop Hibernate once the children are already deleted, but it does stop any hand-written `DELETE` that forgot about them.

## 1-1 and n-n

A user profile is the usual 1-1. Use `@MapsId` so that `UserProfile` shares the primary key of `User` and needs no extra column. Don't declare the opposite end on `User` unless you need it. `User` has no column that says whether a profile exists, so Hibernate has to go and ask on every load, even if you wrote LAZY.

Courses and tags are n-n and need a join table. Declare it as a `Set`. With a `List`, removing one tag makes Hibernate delete all of that course's join rows and insert the remaining ones again. Keep cascading deletes away from here too, since other courses still use the "Java" tag.

When the join table needs one more column, such as the enrolment date or a score, turn it into its own entity, like `Enrollment` with two `@ManyToOne`s. For anything that looks likely to grow, I usually start that way, because changing it later is far more work.

## Exercises

### Exercise 1: Review a course import method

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
The courses are added only to the `mappedBy` side. Cascade `PERSIST` still saves the new rows, but nobody set `teacher`, so `teacher_id` is `null`. If the mapping or the column says NOT NULL, you get an error on flush. If not, the courses sit there orphaned and nobody notices.

The test passes because it reads the list in memory. Call `flush()` and `clear()`, then query `courses` by `teacher_id`.

Fix it with `t.addCourse(new Course(title))`, and make the column NOT NULL in the migration so the next mistake shows up at once.
::::

### Exercise 2: Fifteen minutes after the delete

Back to the incident at the top. The SQL log has `delete from enrollments` 3,400 times, `delete from courses` 12 times and `delete from teachers` once. The diff that just went out only added `cascade = CascadeType.ALL` on `Teacher.courses`. Why did the enrolments go too, what do you do in the first 15 minutes, and what is the real fix afterwards?

::::deep[Solution to Exercise 2]
`Course.enrollments` already had `cascade = ALL`. Nobody deleted courses before, so it never did any harm. The new diff added one more link, and the delete travelled from teacher to course to enrolment.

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
