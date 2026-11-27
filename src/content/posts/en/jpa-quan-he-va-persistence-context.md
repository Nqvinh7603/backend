---
title: "ORM and JPA: entity relationships, owning sides and mappedBy"
description: "Mapping one-to-one, one-to-many and many-to-many in JPA: where the foreign key goes, owning sides and mappedBy, @MapsId, cascades and orphanRemoval, Set instead of List for @ManyToMany, and when a join table needs its own entity."
date: 2026-11-17
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [jpa, entity-relationships, mapped-by, owning-side, cascade, many-to-many]
---

> **ORM and JPA** series: [1. Entities and repositories](/en/posts/orm-va-jpa) · **2. Entity relationships** · [3. The E-Learning schema, DTOs, JSON](/en/posts/jpa-anh-xa-e-learning-va-json) · [4. Persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1) · [5. JPQL, @Transactional, locking](/en/posts/orm-va-jpa-phan-2)

:::summary
```mermaid
flowchart LR
  C["Course.teacher<br/>@ManyToOne"] -->|"Hibernate writes"| F[("courses.teacher_id")]
  T["Teacher.courses<br/>mappedBy"] -.->|"read only"| F
```

- A database has one real direction: the FK sits in one table. Java objects point both ways; the ORM trusts only one.
- The owning side holds the FK (`@JoinColumn`, `@JoinTable`); the `mappedBy` side is the inverse side, for navigation only.
- Change only the `mappedBy` side and the FK stays `null`: use a helper that updates both sides.
- Make every association LAZY; cascade `ALL` and `orphanRemoval` only for true composition, never on `@ManyToMany`.
- Many-to-many uses a `Set`; a join table that needs extra columns becomes its own entity.

**Read on if:** you're about to map tables with foreign keys, or to review AI-written entities with `mappedBy`, `cascade` or `@ManyToMany`.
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

## 1. The real problem

An admin deletes the account of a teacher who has left. One `DELETE /teachers/7` request returns `204` and takes **12 courses and 3,400 student enrolments** with it. The code has no `delete` for courses anywhere: just one `cascade = ALL` on an entity.

## 2. Why it happens

**Key idea:** in a database a relationship has one real direction, the foreign key; objects point both ways, so the ORM has to know which direction is the truth and how far operations spread.

Picture the FK as the owner's name on a car's registration. The list of cars in the owner's notebook (`mappedBy`) is only for lookups: adding a car to the notebook doesn't change the registration.

```mermaid
flowchart TD
  subgraph OBJ["In memory: two directions"]
    T["Teacher.courses"] <--> C["Course.teacher"]
  end
  subgraph DB["In the database: one direction"]
    CT[("courses.teacher_id → teachers.id")]
  end
  C -->|"owning side: the ORM writes the column"| CT
  T -.->|"inverse side: ignored on write"| CT
```

This isn't specific to JPA. EF Core, Django ORM, Prisma and GORM all make you name the FK column (`HasForeignKey`, `ForeignKey`, `@relation(fields: ...)`) and all offer cascading deletes. Four common failures:

| Failure | Symptom | Root cause |
| --- | --- | --- |
| `null` FK | after saving, `teacher_id` is empty or a `NOT NULL` error | only the `mappedBy` side was changed |
| Cascading delete | deleting one parent row wipes a whole tree | cascade `REMOVE`/`ALL` on something that isn't composition |
| Join table rewritten | removing 1 tag logs 1 `DELETE` and 49 `INSERT`s | many-to-many as an unordered `List` (a "bag") |
| Extra query | every `User` load runs one more query for the profile | the inverse side of a one-to-one can't be lazy |

## 3. Mental model

**Key idea:** before writing an annotation, answer three questions: which table holds the FK, can the child live without the parent, and which direction does the code really need.

- **Where the FK lives** decides the owning side: one-to-many on the "many" side, one-to-one on the dependent table with `UNIQUE`, many-to-many in a join table.
- **Can the child live without the parent** decides cascading: an `OrderLine` can't live without its `Order`, but a `Course` still matters after its teacher leaves.
- **Which direction you need** decides one-way or two-way: start with a unidirectional `@ManyToOne` and add the collection when a real screen needs it.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Unidirectional `@ManyToOne` | the default for every one-to-many | |
| Add `@OneToMany(mappedBy)` | you navigate parent to children and the collection is small | the children run to tens of thousands of rows: use a paged query |
| `cascade = ALL` + `orphanRemoval` | composition: `Order`-`OrderLine` | business data with its own life: `Teacher`-`Course` |
| `@OneToOne` + `@MapsId` | the secondary table shares the main table's PK | the two tables have separate lifecycles |
| `@ManyToMany` + `Set` | the join table has only the two FK columns | you need more columns: enrolment date, grade |
| Join entity (two `@ManyToOne`s) | the relationship has its own attributes | it's just a label that will never gain columns |

## 4. In Java

**Key idea:** the owning side carries the column information, the inverse side has only `mappedBy` naming the Java field on the other side; a helper keeps both directions in sync.

```java
@Entity
public class Course {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)   // default is EAGER: switch to LAZY
    @JoinColumn(name = "teacher_id", nullable = false)     // owning side: holds the FK
    private Teacher teacher;

    @ManyToMany
    @JoinTable(name = "course_tags",
        joinColumns = @JoinColumn(name = "course_id"),
        inverseJoinColumns = @JoinColumn(name = "tag_id"))
    private Set<Tag> tags = new HashSet<>();               // Set, not List
}

@Entity
public class Teacher {
    @OneToMany(mappedBy = "teacher",                       // field name, not column name
               cascade = {CascadeType.PERSIST, CascadeType.MERGE})  // no REMOVE
    private List<Course> courses = new ArrayList<>();

    public void addCourse(Course c) {
        courses.add(c);
        c.setTeacher(this);                                // write the owning side, or the FK is null
    }
}
```

Other languages: EF Core declares `HasOne().WithMany().HasForeignKey()` and `OnDelete(DeleteBehavior.Restrict)`; Django uses `ForeignKey(on_delete=models.PROTECT, related_name=...)`; Prisma writes `@relation(fields: [teacherId], references: [id], onDelete: Restrict)`. The mappings below hold for Jakarta Persistence 3.2 and Hibernate 7 (Spring Boot 4).

::::deep[Where the FK goes, and the ERD used in this post]
An entity is something to store (Teacher, Course), attributes are its properties (id, name), and a relationship links entities:

| Kind | Example |
| --- | --- |
| **One-to-One (1-1)** | Each student borrows one book, each book is lent to one student |
| **One-to-Many (1-n)** | Each student can borrow many books |
| **Many-to-Many (n-n)** | A student attends many classes, a class has many students |

Tables are linked by foreign keys (FK: a column pointing at another table's primary key; the database won't let it point at a missing row). The kind of relationship decides where the FK goes.

| Relationship | Where the FK goes | Why |
| --- | --- | --- |
| 1-1 | **the dependent table** (the one that can't exist on its own), plus **UNIQUE** | without UNIQUE two rows can point at the same parent, and you've built a 1-n by accident |
| 1-n | **must** be on the "many" side (each book stores `student_id`) | on the "one" side a cell would hold several values, breaking first normal form |
| n-n | a **join table** with two FK columns | the pair usually forms the join table's primary key |

The trimmed-down model used in this post (the full schema, with chapters, lessons, progress and addresses, is in [part 3](/en/posts/jpa-anh-xa-e-learning-va-json)):

```mermaid
erDiagram
  USERS ||--|| USER_PROFILES : has
  TEACHERS ||--o{ COURSES : teaches
  STUDENTS ||--o{ ENROLLMENTS : makes
  COURSES ||--o{ ENROLLMENTS : has
  COURSES }o--o{ TAGS : labeled_with

  USERS {
    bigint id PK
    varchar username
  }
  USER_PROFILES {
    bigint user_id PK,FK
    varchar full_name
  }
  TEACHERS {
    bigint id PK
    varchar name
  }
  COURSES {
    bigint id PK
    bigint teacher_id FK
    varchar title
  }
  STUDENTS {
    bigint id PK
    varchar name
  }
  ENROLLMENTS {
    bigint id PK
    bigint student_id FK
    bigint course_id FK
    datetime enrolled_at
  }
  TAGS {
    bigint id PK
    varchar name
  }
```

Student-Course is fundamentally many-to-many, but it needs enrolment date, payment and progress, so the join table becomes its own entity, `Enrollment`.
::::

::::deep[Owning side and mappedBy: terms often used backwards]
The owning side holds the FK (`@JoinColumn`, or `@JoinTable` for many-to-many); Hibernate only looks at it when writing the FK. The `mappedBy` side is the inverse side, purely for navigation. The value of `mappedBy` is the **Java field name** on the other entity, not a column name.

:::pitfall[Changes made only on the `mappedBy` side are not written to the database]{level=mid}
`mappedBy` is often described as "marks the entity that owns the relationship (the one without the foreign key)": right about the FK location, but **the terminology is reversed**. Per the JPA spec the `mappedBy` side is the *inverse* side and the FK holder is the *owning* side.

The classic bug: calling `teacher.getCourses().add(course)` without `course.setTeacher(teacher)` leaves `teacher_id` as `null`.
:::

The owning side always carries the column information (`@JoinColumn`, `@MapsId`, `@JoinTable`); the inverse side is always `mappedBy`.

| Annotation | Owning side has | Inverse side has | Default fetch |
| --- | --- | --- | --- |
| `@OneToOne` | `@JoinColumn` (or `@MapsId`) | `mappedBy` | EAGER |
| `@ManyToOne` / `@OneToMany` | `@ManyToOne` + `@JoinColumn` | `@OneToMany(mappedBy)` | EAGER / LAZY |
| `@ManyToMany` | `@JoinTable(joinColumns, inverseJoinColumns)` | `mappedBy` | LAZY |
::::

::::deep[One-to-one with @MapsId]
`@OneToOne` + `@JoinColumn` goes on the dependent table, `mappedBy` on the main one. Example: each `User` has exactly one `UserProfile` (full name, date of birth).

```java
@Entity
@Table(name = "users")
public class User {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String username;

    @OneToOne(mappedBy = "user", cascade = CascadeType.ALL, orphanRemoval = true)
    private UserProfile profile;

    public void setProfile(UserProfile profile) { // keep both sides in sync
        this.profile = profile;
        profile.setUser(this);
    }
}

@Entity
@Table(name = "user_profiles")
public class UserProfile {
    @Id
    private Long id; // same value as users.id

    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "user_id")
    private User user;

    private String fullName;
}
```

- `@JoinColumn(name = "user_id")` on `UserProfile` is the owning side, holding the FK to `users`; `mappedBy = "user"` on `User` is the inverse side.
- `CascadeType.ALL` is reasonable because the profile belongs to the user.
- `@OneToOne` and `@ManyToOne` default to EAGER (many examples use `FetchType.EAGER`), but **always set LAZY** ([part 4 of the series](/en/posts/jpa-persistence-context-va-n-plus-1)).
- `@MapsId`: `user_profiles.user_id` is both PK and FK, no separate id column or index; look up a profile with `findById(userId)`.

:::pitfall[The inverse side of a `@OneToOne` can't be lazy]{level=senior}
In a bidirectional `@OneToOne` (`User.profile` has `mappedBy`, `UserProfile` holds the FK), the inverse side **can't be lazy** without bytecode enhancement: Hibernate must query to learn whether it's `null`, so loading a `User` always triggers a query for its `UserProfile`. If you don't need to navigate from `User`, drop the `profile` field. The Hibernate 7 guide recommends a unidirectional `@OneToOne` with `@MapsId`.
:::
::::

::::deep[Full one-to-many, cascades and orphanRemoval]
`@ManyToOne` + `@JoinColumn` on the "many" side is always the owning side; `@OneToMany(mappedBy)` goes on the "one" side. The `addCourse` helper writes both sides so the FK isn't `null`.

```java
@Entity
public class Teacher {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    @OneToMany(mappedBy = "teacher", cascade = {CascadeType.PERSIST, CascadeType.MERGE})
    private List<Course> courses = new ArrayList<>();

    public void addCourse(Course course) {
        courses.add(course);
        course.setTeacher(this); // write the owning side, or the FK stays null
    }

    public void removeCourse(Course course) {
        courses.remove(course);
        course.setTeacher(null);
    }
}

@Entity
public class Course {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "teacher_id", nullable = false)
    private Teacher teacher;
}
```

- `@OneToMany` is LAZY by default: `courses` is queried only when touched (`teacher.getCourses().size()`).
- **`orphanRemoval = true`** deletes a child once it's **removed from the collection**; `CascadeType.REMOVE` only when the **parent is deleted**. Use it for true composition (`Order` and `OrderLine`).

:::tradeoff[Cascade `ALL` vs only `PERSIST`/`MERGE` on `@OneToMany`]{level=mid}
`CascadeType.ALL` on `Teacher.courses` includes `REMOVE`: deleting a teacher **deletes every course**, and if courses cascade to enrolments, student data goes too.

Important business data cascades only `PERSIST`/`MERGE`, or nothing. `ALL` (with `orphanRemoval`) only fits true composition, where the child can't live without its parent.
:::

**Avoid a unidirectional `@OneToMany` without `@JoinColumn`**: Hibernate then creates a `teacher_courses` join table as if it were many-to-many, with an extra table and extra SQL. If you only need one direction, pick `@ManyToOne`.
::::

::::deep[Many-to-many, Set instead of List, and the join entity]
The owning side gets `@ManyToMany` + `@JoinTable`, the other side `mappedBy`. The classic example is `User` - `Address` (a person lives at many addresses, an address houses many people); the pet project uses `Course` - `Tag`.

```java
@Entity
public class Course {
    // ...
    @ManyToMany
    @JoinTable(
        name = "course_tags",
        joinColumns = @JoinColumn(name = "course_id"),        // FK to this entity
        inverseJoinColumns = @JoinColumn(name = "tag_id"))    // FK to the other entity
    private Set<Tag> tags = new HashSet<>();

    public void addTag(Tag tag) { tags.add(tag); tag.getCourses().add(this); }
    public void removeTag(Tag tag) { tags.remove(tag); tag.getCourses().remove(this); }
}

@Entity
public class Tag {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true)
    private String name;

    @ManyToMany(mappedBy = "tags")
    private Set<Course> courses = new HashSet<>();
}
```

- `@JoinTable`: `name` is the join table, `joinColumns` is the FK back to the entity *declaring* `@JoinTable`, `inverseJoinColumns` is the FK to the other entity.
- **Never cascade `REMOVE`/`ALL` on `@ManyToMany`**: deleting a course would delete tags that other courses still use.

:::pitfall[A `List` in `@ManyToMany` deletes and re-inserts the whole join table]{level=mid}
**Use a `Set`, not a `List`.** A `List` without `@OrderColumn` is a "bag": removing one element makes Hibernate **delete all** of that entity's join-table rows and re-insert the rest.
:::

:::tradeoff[`@ManyToMany` vs a dedicated join entity]{level=mid}
`@ManyToMany` + `@JoinTable` is enough when the join table holds only the two FK columns (`course_tags`). **If it needs extra columns** (enrolment date, grade...), promote it to an entity with two `@ManyToOne`s, like `Enrollment`: one more entity to manage, but you can store relationship attributes and put a unique constraint on the FK pair.
:::

```java
@Entity
@Table(name = "enrollments",
       uniqueConstraints = @UniqueConstraint(columnNames = {"student_id", "course_id"}))
public class Enrollment {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id")
    private Student student;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "course_id")
    private Course course;

    private Instant enrolledAt;
}
```
::::

::::deep[References]
- Hibernate ORM 7.2 User Guide, Associations (`@ManyToOne`/`@OneToOne` default to EAGER, the parent side of a bidirectional `@OneToOne` can't be lazy without bytecode enhancement, `@ManyToMany` deletes and re-inserts join rows, no cascading `REMOVE` on many-to-many): https://docs.hibernate.org/orm/7.2/userguide/html_single/
- Jakarta Persistence 3.2: https://jakarta.ee/specifications/persistence/3.2/
- Spring Boot 4.0 uses Jakarta Persistence 3.2 and Hibernate 7: https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Release-Notes
::::

## 5. Working with AI

**Key idea:** AI generates entities fast and tends to copy `cascade = CascadeType.ALL`, a `List` for many-to-many and `FetchType.EAGER`; what you must check yourself is the FK, the data lifecycle and the SQL it produces.

**Hand to AI:** generating entities from an existing SQL migration, writing the two-sided `add…`/`remove…` helpers, writing an integration test that saves and reads back from the DB, and summarising a long SQL log into "which statement ran how many times".

**Check yourself in AI-written code:**

- [ ] Every `@JoinColumn` matches the FK column in the migration; `mappedBy` names the right field on the other side.
- [ ] Bidirectional associations have a helper that updates the owning side too.
- [ ] `@ManyToOne` and `@OneToOne` have `fetch = FetchType.LAZY`.
- [ ] No `REMOVE`/`ALL` on `@ManyToMany`, or on any association where the child lives independently.
- [ ] `@ManyToMany` uses a `Set`; a join table with a third column is its own entity.
- [ ] No unidirectional `@OneToMany` without `@JoinColumn` (it creates an extra table).
- [ ] Turn on `spring.jpa.show-sql` or SQL logging in tests: the number of statements matches what you expect.

**Sample prompt:**

```text
Below are the migrations for teachers, courses, tags, course_tags and enrollments.
1. Generate JPA entities (Jakarta Persistence 3.2). Every @ManyToOne/@OneToOne is LAZY.
2. For each association, state which table holds the FK, which side owns it, which side is mappedBy.
3. State the cascade you chose for each and why; no cascading REMOVE if the child lives on its own.
4. Write an integration test: add a course via teacher.addCourse, flush, clear, read back and check teacher_id.
Don't write any service until I've reviewed the table from steps 2 and 3.
```

## 6. Exercises for the AI era

**Key idea:** practise reading mappings and SQL logs, not typing annotations.

### Exercise 1: Review a course-import method an AI wrote

The AI wrote the method below and says "cascade PERSIST takes care of saving the courses". A test calls it and checks `teacher.getCourses().size()` is 3. Find the bug, name a test that proves it, then fix it.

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
- The bug: it adds only to the `mappedBy` side. Cascade `PERSIST` still inserts the `courses` rows, but Hibernate doesn't look at this collection to write the FK, so `teacher_id` is `null`. With a `NOT NULL` column the flush fails; without one, the courses are silently orphaned.
- The test passes because it reads the in-memory collection. The right test: `flush()`, `clear()`, then query `courses` by `teacher_id` from the DB, or read back `course.getTeacher().getId()`.
- Fix: call `t.addCourse(new Course(title))`, whose helper sets `course.setTeacher(this)`. Put `nullable = false` on the `@JoinColumn` and `NOT NULL` in the migration so the mistake surfaces early.
::::

### Exercise 2: Choose between two Student-Course designs

Students enrol in courses; next month the product needs the enrolment date, later grades and progress. The AI offers two options: **(A)** `@ManyToMany List<Course> courses` with `@JoinTable(name = "student_courses")`; **(B)** an `Enrollment` entity with two `@ManyToOne`s and a unique constraint on the FK pair. Pick one, explain, and say when the other would be right.

::::deep[Solution to Exercise 2]
- Pick **(B)**. The relationship has its own attributes (enrolment date, grade), which can't live in a `@JoinTable`. A separate entity also gives you a unique constraint on `(student_id, course_id)`, direct queries on `Enrollment` and paging by date.
- (A) has two more problems: an unordered `List` is a bag, so dropping one course deletes and re-inserts all of that student's rows; and moving from (A) to (B) later needs a data migration.
- (A) is only right when the join table will surely hold just the two FKs, like `Course`-`Tag`, and then with a `Set`.
::::

### Exercise 3: Read an incident

After a deploy, the "delete a teacher who left" feature ran once in production. The SQL log of that request:

```text
delete from enrollments where id=?      -- 3400 times
delete from courses where id=?          -- 12 times
delete from teachers where id=?         -- once
```

The diff just deployed contains `@OneToMany(mappedBy = "teacher", cascade = CascadeType.ALL)` on `Teacher.courses`, and `Course.enrollments` already had `cascade = ALL`. Diagnose, say what you do in the next 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- Diagnosis: cascade `REMOVE` (part of `ALL`) spread two levels, `Teacher` → `Course` → `Enrollment`. Hibernate deletes each child row first to satisfy the FKs, hence 3,400 separate `delete` statements.
- 15 minutes: disable the feature (feature flag or rollback), pin down the time window, restore the three tables from backup or point-in-time recovery into a scratch schema and copy back exactly the deleted rows.
- Root fix: `Teacher.courses` cascades only `PERSIST`/`MERGE`. A teacher who leaves gets a status flag (soft delete) and the courses move to someone else. Add `ON DELETE RESTRICT` to the FK so the DB refuses next time, and a test asserting that deleting a teacher who still has courses fails.
::::

::::deep[More: exercises on the E-Learning schema and further reading]
The relationship-mapping exercise uses the full E-Learning schema; its solution is in [part 3, Exercise 4](/en/posts/jpa-anh-xa-e-learning-va-json). Exercises on entities, repositories and CRUD are in [part 1](/en/posts/orm-va-jpa). Read part 1 and the ERD and foreign key material in the [Databases](/en/posts/database-erd-join-group-by) series first.

Read up on Spring **filters** (servlet filters that run before the DispatcherServlet, used for logging, trace ids and authentication) and **Dependency Injection** (see [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection)).

After this post: [part 3](/en/posts/jpa-anh-xa-e-learning-va-json) applies these mappings to a real E-Learning schema and deals with JSON recursion, [part 4](/en/posts/jpa-persistence-context-va-n-plus-1) covers the persistence context and N+1, and [part 5](/en/posts/orm-va-jpa-phan-2) covers JPQL, `@Transactional` and locking.
::::

## Remember

- [ ] Where the FK goes for 1-1, 1-n and n-n; why 1-1 needs `UNIQUE`.
- [ ] The owning side holds the FK; `mappedBy` marks the inverse side and names the other field.
- [ ] Why `teacher.getCourses().add(course)` alone leaves `teacher_id` as `null`.
- [ ] Every association LAZY; the inverse side of a `@OneToOne` can't be lazy.
- [ ] Choose cascades by asking "can the child live without the parent"; know when `ALL`/`orphanRemoval` deletes data by mistake.
- [ ] Choose between `@ManyToMany` with a `Set` and a dedicated join entity.
- [ ] Review AI-generated entities with the checklist in section 5, and ask for a flush-clear-read-back test as proof.

## Useful phrases for interviews

- "The owning side is the one with the foreign key; mappedBy just marks the inverse side for navigation."
- "I default every association to LAZY and decide what to fetch per use case."
- "I'd rather not cascade removals here, because deleting a teacher shouldn't wipe out course history."
- "Since the profile shares the user's primary key through @MapsId, there's no extra column or index to maintain."
- "As soon as the join table needed a rating column, we promoted it to an entity with two many-to-one associations."
- "A unidirectional many-to-one is usually all you need; I add the collection side only when navigation really needs it."
- "Cascade ALL with orphan removal only makes sense for true composition, like an order and its lines."
- "I use a Set for many-to-many, otherwise Hibernate rewrites the whole join table on every removal."

Next up: [ORM and JPA part 3: mapping the E-Learning schema, DTOs and JSON recursion](/en/posts/jpa-anh-xa-e-learning-va-json).
