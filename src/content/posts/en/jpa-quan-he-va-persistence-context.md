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

[Part 1](/en/posts/orm-va-jpa) built entities, repositories and services for individual tables. In this part the entities start pointing at each other: which table holds the foreign key, which entity "owns" the relationship, what `mappedBy` really means, and how far a cascade can safely reach. It's also where the slides get the terminology backwards, and where the classic bug "I added it to the list but the FK column is still `null`" comes from.

What's covered: mapping one-to-one, one-to-many and many-to-many (owning side, `mappedBy`, cascades, `orphanRemoval`) on a trimmed-down model. Read part 1 and the ERD and foreign key material in the [Databases](/en/posts/database-erd-join-group-by) series first. After this, [part 3](/en/posts/jpa-anh-xa-e-learning-va-json) applies these mappings to the course's real E-Learning schema and deals with JSON recursion, [part 4](/en/posts/jpa-persistence-context-va-n-plus-1) covers the persistence context and N+1, and [part 5](/en/posts/orm-va-jpa-phan-2) covers JPQL, `@Transactional` and locking.

## 1. Relationships between entities

### 1.1. Entities, attributes, relationships

- **Entity**: something the system needs to store, e.g. Teacher, Course, Student.
- **Attribute**: a property of an entity: id, name, age...
- **Relationship**: how entities relate. Three kinds:
  - **One-to-one (1-1)**: each student may borrow exactly one book, and each book goes to one student.
  - **One-to-many (1-n)**: each student may borrow many books.
  - **Many-to-many (n-n)**: a student attends many classes, a class has many students.

### 1.2. How a relational database represents them

A relational database is a set of tables, one per entity, linked by keys:

- **Primary key**: a column (or set of columns) that uniquely identifies each row.
- **Foreign key**: a column pointing at another table's primary key; it's the "common ground" that joins two tables. The database enforces it: you can't point at a row that doesn't exist.

Where the foreign key goes:

- **1-1**: in theory either table works, but **put it on the dependent table** (the one that can't exist on its own) and add a **UNIQUE** constraint on it; otherwise the database happily allows two rows to point at the same parent and you've built a 1-n by accident.
- **1-n**: the FK **must** go on the "many" side (each book stores `student_id`). Putting it on the "one" side would need several values in one cell, breaking first normal form.
- **n-n**: you need a **join table** with two FK columns pointing at both tables; the pair usually forms the join table's primary key.

A trimmed-down design used for the examples in this post (the course's full schema, with chapters, lessons, learning progress and addresses, is mapped in [part 3](/en/posts/jpa-anh-xa-e-learning-va-json)):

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

Notice that Student-Course is fundamentally many-to-many, but because we need extra data (enrolment date, payment status, progress) the join table becomes an entity of its own, `Enrollment`. That's what most real systems end up doing.

### 1.3. Owning side and mappedBy (the slides get this backwards)

Before going through each kind, here's the single most important concept for bidirectional relationships in JPA:

- **Owning side**: the entity that **holds the foreign key**, marked with `@JoinColumn` (or `@JoinTable` for many-to-many). Hibernate **only looks at this side** when deciding what to write to the FK column.
- **Inverse side**: the entity that declares `mappedBy = "fieldOnTheOtherSide"`. It exists purely for navigation in Java; **changes made only here are not written to the database**.

:::pitfall[Changes made only on the `mappedBy` side are not written to the database]{level=mid}
In a bidirectional JPA relationship, the side holding the foreign key (`@JoinColumn`) is the *owning* side, the side declaring `mappedBy` is the *inverse* side, and Hibernate only looks at the owning side when writing the FK column. The slides describe `mappedBy` as "marks the entity that owns the relationship (the one without the foreign key)". The part about the FK location is right (the `mappedBy` side holds no FK), but **the terminology is reversed**: per the JPA spec the `mappedBy` side is the *inverse* side and the FK holder is the *owning* side. Getting this wrong leads to a classic bug: calling `teacher.getCourses().add(course)` without `course.setTeacher(teacher)` leaves `teacher_id` as `null`.
:::

The value of `mappedBy` is the **Java field name** on the other entity, not a column name.

### 1.4. One-to-one

Example: each `User` has exactly one `UserProfile` (full name, date of birth), and a profile can't exist without its user.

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
    private Long id; // shares its value with users.id

    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "user_id")
    private User user;

    private String fullName;
}
```

- `@OneToOne` declares the one-to-one relationship.
- `@JoinColumn(name = "user_id")` on `UserProfile`: this is the owning side, holding the FK to `users`.
- `mappedBy = "user"` on `User`: the inverse side; `"user"` is the field name in `UserProfile`.
- `cascade = CascadeType.ALL`: persist, merge, remove... on `User` propagate to `UserProfile`. Reasonable here because the profile belongs to the user.
- The slides use `fetch = FetchType.EAGER`: loading a user loads the profile too. EAGER is indeed the default for `@OneToOne` and `@ManyToOne`, but the recommendation is to **always set LAZY** and fetch deliberately when needed (see [part 4 of the series](/en/posts/jpa-persistence-context-va-n-plus-1)).

Senior tip: `@MapsId` makes `UserProfile` share the primary key of `User` (`user_profiles.user_id` is both PK and FK). No separate id column, no extra index, and looking up a profile is just `findById(userId)`.

:::pitfall[The inverse side of a `@OneToOne` can't be lazy]{level=senior}
In a bidirectional `@OneToOne` (say `User` has a `profile` field with `mappedBy`, and `UserProfile` holds the FK), **the inverse side of a @OneToOne can't be lazy** in Hibernate without bytecode enhancement: Hibernate has to query to find out whether it's `null` or not, so loading a `User` always triggers a query for its `UserProfile`. If you don't really need to navigate from `User`, drop the `profile` field altogether.
:::

### 1.5. One-to-many

Example: a `Teacher` teaches many `Course`s, each `Course` has one `Teacher`. The FK `teacher_id` lives in `courses` (the many side).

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

- `@OneToMany` on the "one" side, `@ManyToOne` on the "many" side.
- `@ManyToOne` + `@JoinColumn` is the owning side. In a bidirectional one-to-many, the owning side is **always** the `@ManyToOne`.
- `fetch = FetchType.LAZY` on `@OneToMany` (also the default): loading a `Teacher` doesn't query `courses` until you touch it, e.g. `teacher.getCourses().size()`.

:::tradeoff[Cascade `ALL` vs only `PERSIST`/`MERGE` on `@OneToMany`]{level=mid}
The slides use `cascade = CascadeType.ALL` on `Teacher.courses`. Think twice: `ALL` includes `REMOVE`, so deleting a teacher **deletes every course** (and if courses cascade to enrolments, student data goes too). For important business data you usually cascade only `PERSIST`/`MERGE`, or nothing. `ALL` (with `orphanRemoval`) only fits true composition, where the child can't exist without its parent (e.g. `Order` and `OrderLine`).
:::

- **`orphanRemoval = true`** is not the same as `CascadeType.REMOVE`: it deletes a child once it's **removed from the collection** (no parent any more), while `REMOVE` deletes children only when the **parent is deleted**. Use it for true composition (e.g. `Order` and `OrderLine`).
- **Avoid a unidirectional `@OneToMany` without `@JoinColumn`**: Hibernate then creates a `teacher_courses` join table as if it were many-to-many, with an extra table and extra SQL. If you only need one direction, pick `@ManyToOne`.

### 1.6. Many-to-many

The slides' example: each `User` has many `Address`es and each `Address` houses many `User`s. In the pet project: a `Course` has many `Tag`s and a `Tag` belongs to many `Course`s.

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

- `@ManyToMany` declares the many-to-many relationship.
- `@JoinTable` sits on the owning side: `name` is the join table, `joinColumns` is the FK back to the entity *declaring* `@JoinTable`, `inverseJoinColumns` is the FK to the other entity.
- `mappedBy = "tags"` on `Tag`: the inverse side.

What the slides leave out:

:::pitfall[A `List` in `@ManyToMany` deletes and re-inserts the whole join table]{level=mid}
**Use a `Set`, not a `List`** for `@ManyToMany`. A `List` without `@OrderColumn` is a Hibernate "bag": removing one element makes Hibernate **delete all** of that entity's rows in the join table and re-insert the rest.
:::

- **Never use `CascadeType.REMOVE` or `ALL` on `@ManyToMany`**: deleting a course would delete its tags, which other courses still use.

:::tradeoff[`@ManyToMany` vs a dedicated join entity]{level=mid}
`@ManyToMany` + `@JoinTable` is enough when the join table holds only the two FK columns (e.g. `course_tags`). **If the join table needs extra columns** (enrolment date, grade...), `@ManyToMany` is no longer enough; promote it to an entity with two `@ManyToOne`s, like `Enrollment`. You manage one more entity, but you can store attributes of the relationship and put a unique constraint on the FK pair.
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

### 1.7. Cheat sheet

| Annotation | Owning side has | Inverse side has | Default fetch |
| --- | --- | --- | --- |
| `@OneToOne` | `@JoinColumn` (or `@MapsId`) | `mappedBy` | EAGER |
| `@ManyToOne` / `@OneToMany` | `@ManyToOne` + `@JoinColumn` | `@OneToMany(mappedBy)` | EAGER / LAZY |
| `@ManyToMany` | `@JoinTable(joinColumns, inverseJoinColumns)` | `mappedBy` | LAZY |

## Exercises

This lesson's relationship-mapping exercise works on the full E-Learning schema, so its solution lives in [part 3, Exercise 4](/en/posts/jpa-anh-xa-e-learning-va-json). The exercises on entities, repositories and CRUD are in [part 1](/en/posts/orm-va-jpa).

### Further reading from the slides

The slides suggest reading up on entity relationships (covered in section 1), Spring **filters** (servlet filters that run before the DispatcherServlet, used for logging, trace ids and authentication) and **Dependency Injection** (see [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection)).

## Interview questions

### Junior

:::interview[In a one-to-many relationship, where does the foreign key go and why?]{level=junior}
On the "many" table (each course stores `teacher_id`). On the "one" side a single cell would have to hold many values, which breaks first normal form. In JPA the `@ManyToOne` side holds the FK and is the owning side.
:::

:::interview[What is mappedBy for?]{level=junior}
It marks the inverse side of a bidirectional relationship; its value is the field name on the other entity. The `mappedBy` side holds no FK and changes made only there aren't written to the database; Hibernate relies solely on the owning side (the one with `@JoinColumn`/`@JoinTable`).
:::

:::interview[What does a unidirectional `@OneToMany` without `@JoinColumn` produce?]{level=junior}
Hibernate treats it like a many-to-many and creates an extra join table (e.g. `teacher_courses`); every child you add means another INSERT into that table, even though the business only needs a `teacher_id` column on the child table. If you need only one direction, map `@ManyToOne` on the child; if you need both, add `@OneToMany(mappedBy = ...)` on the parent.
:::

### Mid

:::interview[How do CascadeType.REMOVE and orphanRemoval differ?]{level=mid}
`REMOVE` deletes children when the parent is deleted. `orphanRemoval` deletes a child when it's removed from the parent's collection (the link is broken), even if the parent lives on. Both only make sense for true ownership, and never on `@ManyToMany`.
:::

:::interview[Why use a Set instead of a List for @ManyToMany?]{level=mid}
A `List` without an order column is a bag: removing one element makes Hibernate delete all of that entity's rows in the join table and re-insert the rest. A `Set` lets it delete exactly one row. Fetch-joining two bags at once also throws `MultipleBagFetchException`.
:::

:::interview[When do you use `@ManyToMany`, and when do you turn the join table into its own entity?]{level=mid}
`@ManyToMany` + `@JoinTable` when the join table holds only the two FK columns (course–tag, user–address). As soon as the relationship needs attributes of its own (enrolment date, grade, status, rating), it must be a separate entity with two `@ManyToOne`s and a unique constraint on the FK pair. Many teams default to a separate entity from day one, because relationships tend to grow columns.
:::

### Senior

:::interview[Why is the inverse side of a @OneToOne loaded eagerly even when marked LAZY?]{level=senior}
To create a proxy, Hibernate must know whether the association is `null` or not. The owning side has an FK column, so it knows immediately; the inverse side has no column and must query the other table. Workarounds: use `@MapsId` and map only the child-to-parent direction, enable bytecode enhancement, or replace the association with an explicit query when needed.
:::

## Useful phrases for interviews

- "The owning side is the one with the foreign key; mappedBy just marks the inverse side for navigation."
- "I default every association to LAZY and decide what to fetch per use case."
- "I'd rather not cascade removals here, because deleting a teacher shouldn't wipe out course history."
- "Since the profile shares the user's primary key through @MapsId, there's no extra column or index to maintain."
- "As soon as the join table needed a rating column, we promoted it to an entity with two many-to-one associations."
- "A unidirectional many-to-one is usually all you need; I add the collection side only when navigation really needs it."
- "Cascade ALL with orphan removal only makes sense for true composition, like an order and its lines."
- "I use a Set for many-to-many, otherwise Hibernate rewrites the whole join table on every removal."

## Summary

- The FK goes on the many side; for one-to-one put it on the dependent table with `UNIQUE`; many-to-many needs a join table.
- The FK holder is the owning side, the `mappedBy` side is the inverse side; keep both sides in sync with helper methods.
- LAZY by default; cascade `ALL`/`orphanRemoval` only for true composition; `Set` for `@ManyToMany`; a relationship with attributes gets its own join entity.

Next up: [ORM and JPA part 3: mapping the E-Learning schema, DTOs and JSON recursion](/en/posts/jpa-anh-xa-e-learning-va-json).

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
