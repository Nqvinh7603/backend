---
title: "ORM and JPA: mapping the E-Learning schema, DTOs and JSON recursion"
description: "Building an E-Learning schema (user, full_name, course, chapter, lesson, user_course, user_course_lesson, address), mapping every relationship to JPA with @EmbeddedId and composite foreign keys, then fixing JSON recursion when returning bidirectional entities: @JsonIgnore, @JsonBackReference, @JsonIdentityInfo and DTOs."
date: 2026-11-17
area: database
level: mid
kind: practice
series: backend-fundamentals
tags: [jpa, embedded-id, composite-key, jackson-recursion, json-ignore, dto]
---

> **ORM and JPA** series: [1. Entities and repositories](/en/posts/orm-va-jpa) · [2. Entity relationships](/en/posts/jpa-quan-he-va-persistence-context) · **3. The E-Learning schema, DTOs, JSON** · [4. Persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1) · [5. JPQL, @Transactional, locking](/en/posts/orm-va-jpa-phan-2)

[Part 2](/en/posts/jpa-quan-he-va-persistence-context) explained each kind of relationship on a trimmed-down model; this part applies them to **the real schema of an E-Learning pet project**: eleven tables, a many-to-many with attributes and a progress table with a composite key. The second half deals with what happens when you return those entities from an API: Jackson recursing forever, why `@JsonIgnore` is only a quick fix and why the right fix is a DTO. Read [part 1](/en/posts/orm-va-jpa) (entities, repositories, layers) and [part 2](/en/posts/jpa-quan-he-va-persistence-context) (owning side, `mappedBy`, cascades) first; every mapping here ran on Hibernate 6.6 with H2.

:::summary
- One-to-one User–FullName: the FK `user_id` lives on `full_name`, so `FullName` owns it, with `unique = true`.
- A **plain** many-to-many (User–Address) uses `@ManyToMany`; one **with attributes** (`rating`, `status`) becomes a `UserCourse` entity.
- `UserCourse` uses `@EmbeddedId` + `@MapsId`: the two key columns are also the two FKs.
- The composite FK `(user_id, course_id)` blocks progress without enrolment, but **doesn't** guarantee the lesson's course.
- Fix typos like `Tearcher`, `Lession`, `SLICE`; avoid the names `order`, `user`; store enums as strings.
- Trap #1: returning entities makes Jackson recurse forever and leaks `password`; fix it with DTOs.

**Picture it:** the entity is the original file in the cabinet, the DTO is a certified extract: only the lines the recipient needs.
:::

::::sheet
### The E-Learning schema
Each relationship gets its own mapping. The 1-n chain **Teacher → Course → Chapter → Lesson** uses `@ManyToOne(fetch = LAZY)` on the child table, with no `REMOVE` cascade.

```mermaid
flowchart TD
  T["teacher"] -->|1-n| C["course"]
  C -->|1-n| CH["chapter"]
  CH -->|1-n| L["lesson"]
  U["user"] -->|1-1| F["full_name"]
  U -->|"n-n with attributes"| UC["user_course"]
  C --> UC
  U -->|"plain n-n"| A["address"]
```

### Mapping by relationship type
The side holding the FK is the **owning side**. A **plain** n-n uses `@ManyToMany`; an n-n **with attributes** (`rating`, `status`) must become its own entity.

| Relationship | Mapping |
| --- | --- |
| User 1-1 FullName | `FullName` holds the FK, `unique = true` |
| User n-n Address | `@ManyToMany` + `@JoinTable`, a `Set` |
| User n-n Course | Entity `UserCourse`, `@EmbeddedId` |

### A join entity with a composite key
**`@EmbeddedId`** is the composite key, **`@MapsId`** makes its two columns the two FKs. The cost: the id is preassigned, so `save()` goes through merge and fires an extra SELECT.

```java
@Entity @Table(name = "user_course")
public class UserCourse {
    @EmbeddedId private UserCourseId id;
    @MapsId("userId") @ManyToOne(fetch = LAZY)
    private User user;
    @MapsId("courseId") @ManyToOne(fetch = LAZY)
    private Course course;
    private Integer rating;
}
```

### Fixing the schema before it runs
A commonly seen version of this E-Learning diagram has a few things to fix before it runs. The composite FK to `user_course` blocks progress for unenrolled users, but does **not** guarantee the lesson belongs to that course.

- Fix typos: `Tearcher`, `Lession`, `SLICE`
- Avoid names `order`, `user`: SQL keywords
- Store enums as strings (`EnumType.STRING`)
- "Lesson belongs to course": check it in the service

### Returning JSON through DTOs
Bidirectional relationships make **Jackson recurse forever**, and returning entities leaks every column, `password` included. **`@JsonIgnore`** only breaks the loop; the right fix is mapping to a **DTO** in the service while the transaction is open.

| Approach | Result |
| --- | --- |
| `@JsonIgnore` | Breaks the loop, loses a side, still leaks |
| `@JsonIdentityInfo` | Second visit writes only the id |
| DTO (record) | Full control over the JSON |

### Remember
- An n-n with extra columns becomes its own entity.
- 1-1: the FK holder is the owning side, add unique.
- Rename `order`, `user` to dodge SQL keywords.
- Real APIs return DTOs, never entities.
### Interview points
- Why not return entities from an API? → Leaks columns, loops forever, couples API to schema.
- n-n with rating, status? → Its own entity with two `@ManyToOne`s.
- What's the `ByteBuddyInterceptor` error? → Jackson serializing an unloaded LAZY proxy.
### Common mistakes
- Returning bidirectional entities: Jackson loops and the client gets a 500.
- Adding `@JsonIgnore` and assuming `password` no longer leaks.
- Assuming the composite FK guarantees the lesson belongs to the course.
::::


## 1. The E-Learning schema and how to map it to JPA

**Key idea:** `@ManyToOne` on the child for 1-n chains, owning side on the FK table for 1-1, `@ManyToMany` for plain n-n, and n-n with extra columns becomes an entity.

SQL queries on the same model are in the [SQL JOIN and GROUP BY exercises](/en/posts/bai-tap-sql-join-group-by).

### 1.1. Tables and relationships
```mermaid
erDiagram
  USERS ||--o| FULL_NAME : has
  USERS ||--o{ USER_ADDRESS : "lives at"
  ADDRESS ||--o{ USER_ADDRESS : houses
  USERS ||--o{ USER_COURSE : enrolls
  COURSE ||--o{ USER_COURSE : "enrolled by"
  TEACHER ||--o{ COURSE : teaches
  COURSE ||--o{ CHAPTER : contains
  CHAPTER ||--o{ LESSON : contains
  USER_COURSE ||--o{ USER_COURSE_LESSON : tracks
  LESSON ||--o{ USER_COURSE_LESSON : "progress of"

  USERS {
    bigint id PK
    varchar username UK
    varchar password
    varchar nickname
    varchar status
  }
  FULL_NAME {
    bigint id PK
    varchar first_name
    varchar mid_name
    varchar last_name
    bigint user_id FK
  }
  USER_COURSE {
    bigint user_id PK,FK
    bigint course_id PK,FK
    int rating
    varchar review
    varchar status
  }
  USER_COURSE_LESSON {
    bigint user_id FK
    bigint course_id FK
    bigint lesson_id FK
    varchar status
  }
  LESSON {
    bigint id PK
    varchar name
    varchar type
    varchar url
    int sort_order
    bigint chapter_id FK
  }
  ADMIN {
    bigint id PK
    varchar username UK
    varchar password
    varchar status
  }
```

| Table | Role |
| --- | --- |
| `user`, `admin`, `teacher` | Learners, admins, teachers; one table each |
| `full_name` | Dependent side of the one-to-one with `user` |
| `course` → `chapter` → `lesson` | The 1-n chain from Teacher |
| `user_course` | User–Course many-to-many **with attributes**, PK `(user_id, course_id)` |
| `user_course_lesson` | Per-lesson progress of one enrolment |
| `user_address`, `address` | **Plain** User–Address many-to-many |

::::deep[Columns of each table and the fixed value sets]
| Table | Main columns | Role |
| --- | --- | --- |
| `user` | `id`, `username` (unique), `password`, `nickname`, `status` | Learners |
| `full_name` | `id`, `first_name`, `mid_name`, `last_name`, `status`, `user_id` FK | Dependent side of the one-to-one with `user` |
| `admin`, `teacher` | `id`, `username` (unique), `password`, `status` | Admin and teacher accounts, one table each |
| `course` | `id`, `name`, `description`, `status`, `teacher_id` FK | Teacher 1-n Course |
| `chapter` | `id`, `name`, `description`, `order`, `status`, `course_id` FK | Course 1-n Chapter |
| `lesson` | `id`, `name`, `description`, `type`, `url`, `order`, `status`, `chapter_id` FK | Chapter 1-n Lesson |
| `user_course` | PK `(user_id, course_id)`, `rating`, `review`, `status` | User–Course many-to-many **with attributes** (rating, course progress) |
| `user_course_lesson` | `user_id`, `course_id`, `lesson_id`, `status` | Per-lesson progress of one enrolment |
| `user_address`, `address` | `(user_id, address_id)`; `country`, `city`, `district`, `street`, `address_detail` | **Plain** User–Address many-to-many |

Every table (except the two plain join tables) also has `created_date` and `updated_date`. There are three fixed value sets:

- `status` of the configuration tables (`user`, `admin`, `teacher`, `course`, `chapter`, `lesson`): `ACTIVE` / `INACTIVE`.
- `status` of `user_course` and `user_course_lesson`: `START` (default) / `PROCESSING` / `DONE`.
- `lesson.type`: `VIDEO` / `PDF` / `DOCX` / `SLIDE`.
::::

### 1.2. What to fix on the diagram

**Key idea:** fix typos and keyword clashes up front; fixing them later is a migration.

| On the diagram | Correct |
| --- | --- |
| "Tearcher"/"tearcher_id" | `teacher`, `teacher_id` |
| "User_Course_Lession", "Lession" | `lesson` |
| Lesson type "SLICE" | `SLIDE` |

:::pitfall[A column named `order` and a table named `user` clash with SQL keywords]{level=junior}
`ORDER` is a reserved word in every DBMS; `USER` is reserved in PostgreSQL and H2 (not in MySQL), so `@Table(name = "user")` works on MySQL but breaks on H2. Rename them to `sort_order` (or `position`) and `users`.
:::

::::deep[The exact syntax errors and quoting names]
- `CREATE TABLE chapter (..., order INT)` or the SELECTs Hibernate generates fail with a syntax error.
- A table named `user` breaks as soon as you test with H2 or move to PostgreSQL.
- You can keep the names and quote them (`@Column(name = "\"order\"")`, or `hibernate.globally_quoted_identifiers=true`), but then every hand-written SQL statement has to quote them too.
::::

### 1.3. Mapping each table

**Key idea:** the shared columns (`created_date`, `updated_date`) go into a `@MappedSuperclass`; each fixed value set is an enum stored with `EnumType.STRING`.

| Relationship | Mapping |
| --- | --- |
| User 1-1 FullName | `FullName` holds the FK `user_id`, `unique = true`; `User` has `mappedBy = "user"`, `cascade = ALL`, `orphanRemoval` |
| User n-n Address (plain) | `@ManyToMany` + `@JoinTable user_address`, as a `Set` |
| Teacher → Course → Chapter → Lesson | `@ManyToOne(fetch = LAZY, optional = false)` on the child table, never cascade `REMOVE` |
| User n-n Course (with attributes) | A `UserCourse` entity, composite key `@EmbeddedId` + `@MapsId` |
| Per-lesson progress | A `UserCourseLesson` entity: auto-increment id, `UNIQUE` on the three columns, composite FK to `user_course` |

Use `Long` ids instead of `private int id`, and LAZY on the owning side instead of `fetch = FetchType.EAGER`.

::::deep[Mapping details: ids, EAGER and the inverse side of 1-1]
- A `@MappedSuperclass` is a parent class holding shared columns that is not an entity itself.
- `unique = true` on `user_id` so the database really blocks a second full name for the same user. The parent declares a collection only when navigation needs it.
- Code you often see uses `private int id` and `fetch = FetchType.EAGER` on the `User` side. With `Long`, a `null` id unambiguously means "not saved yet".
- The inverse side of a `@OneToOne` is still loaded eagerly (see the pitfall in section 1.4 of [part 2](/en/posts/jpa-quan-he-va-persistence-context)), so if the API rarely needs the full name you can drop the `fullName` field from `User` altogether.
::::
::::deep[Full code: BaseEntity, enums, User, FullName, Address, Course, Lesson]
```java
@MappedSuperclass
public abstract class BaseEntity {
    @CreationTimestamp
    @Column(name = "created_date", updatable = false)
    private Instant createdDate;

    @UpdateTimestamp
    @Column(name = "updated_date")
    private Instant updatedDate;
}

public enum Status { ACTIVE, INACTIVE }               // configuration tables
public enum ProgressStatus { START, PROCESSING, DONE } // user_course, user_course_lesson
public enum LessonType { VIDEO, PDF, DOCX, SLIDE }
```

User, FullName (one-to-one) and Address (plain many-to-many):

```java
@Entity
@Table(name = "users")
public class User extends BaseEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String username;

    @Column(nullable = false)
    private String password;            // store only a hash (BCrypt), never return it

    @Column(length = 50)
    private String nickname;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private Status status = Status.ACTIVE;

    @OneToOne(mappedBy = "user", cascade = CascadeType.ALL, orphanRemoval = true)
    private FullName fullName;

    @ManyToMany
    @JoinTable(name = "user_address",
        joinColumns = @JoinColumn(name = "user_id"),
        inverseJoinColumns = @JoinColumn(name = "address_id"))
    private Set<Address> addresses = new HashSet<>();

    public void setFullName(FullName fullName) {   // keep both sides in sync
        this.fullName = fullName;
        fullName.setUser(this);
    }
}

@Entity
@Table(name = "full_name")
public class FullName extends BaseEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String firstName;
    private String midName;
    private String lastName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private Status status = Status.ACTIVE;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;
}

@Entity
@Table(name = "address")
public class Address {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String country;
    private String city;
    private String district;
    private String street;
    private String addressDetail;

    @ManyToMany(mappedBy = "addresses")
    private Set<User> users = new HashSet<>();
}
```

The Course and Lesson one-to-many chain:

```java
@Entity
@Table(name = "course")
public class Course extends BaseEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String name;

    @Column(length = 1000)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private Status status = Status.ACTIVE;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "teacher_id", nullable = false)
    private Teacher teacher;

    @OneToMany(mappedBy = "course")
    @OrderBy("sortOrder")
    private List<Chapter> chapters = new ArrayList<>();
}

@Entity
@Table(name = "lesson")
public class Lesson extends BaseEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String name;

    @Column(length = 1000)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private LessonType type;

    private String url;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private Status status = Status.ACTIVE;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "chapter_id", nullable = false)
    private Chapter chapter;
}
```

`Teacher` (with `@OneToMany(mappedBy = "teacher") List<Course> courses`), `Admin` and `Chapter` (with `sortOrder` and `@ManyToOne Course course`) follow the same pattern.
::::

**User – Course (many-to-many with attributes)**: `user_course` has `rating`, `review` and `status`, so `@ManyToMany` **won't do** (it only manages the two FK columns). Map it as a `UserCourse` entity with `@EmbeddedId`, plus `@MapsId` so the two key columns are also the two FKs (derived identity: the id comes from the associations).
::::deep[Code: UserCourseId and UserCourse]

```java
@Embeddable
public class UserCourseId implements Serializable {
    private Long userId;
    private Long courseId;

    protected UserCourseId() {}
    public UserCourseId(Long userId, Long courseId) { this.userId = userId; this.courseId = courseId; }

    @Override public boolean equals(Object o) {
        return o instanceof UserCourseId other
            && Objects.equals(userId, other.userId) && Objects.equals(courseId, other.courseId);
    }
    @Override public int hashCode() { return Objects.hash(userId, courseId); }
}

@Entity
@Table(name = "user_course")
public class UserCourse extends BaseEntity {
    @EmbeddedId
    private UserCourseId id;

    @MapsId("userId")
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    @MapsId("courseId")
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "course_id")
    private Course course;

    private Integer rating;
    private String review;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private ProgressStatus status = ProgressStatus.START;

    protected UserCourse() {}
    public UserCourse(User user, Course course) {
        this.id = new UserCourseId(user.getId(), course.getId());
        this.user = user;
        this.course = course;
    }

    public void markInProgress() {
        if (status == ProgressStatus.START) status = ProgressStatus.PROCESSING;
    }
}
```

::::

**Per-lesson progress (`user_course_lesson`)**: an auto-increment id, `UNIQUE(user_id, course_id, lesson_id)`, and a composite FK `(user_id, course_id)` to `user_course` so the database refuses progress for a course the user never enrolled in.
::::deep[UserCourseLesson code and the test run on Hibernate 6.6]
```java
@Entity
@Table(name = "user_course_lesson",
       uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "course_id", "lesson_id"}))
public class UserCourseLesson extends BaseEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumns({
        @JoinColumn(name = "user_id", referencedColumnName = "user_id"),
        @JoinColumn(name = "course_id", referencedColumnName = "course_id")
    })
    private UserCourse userCourse;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lesson_id")
    private Lesson lesson;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private ProgressStatus status = ProgressStatus.START;

    protected UserCourseLesson() {}
    public UserCourseLesson(UserCourse userCourse, Lesson lesson) {
        this.userCourse = userCourse;
        this.lesson = lesson;
    }

    public void complete() { this.status = ProgressStatus.DONE; }
}
```

I ran this mapping on Hibernate 6.6 with H2 (MySQL mode). The scenario: create a user with a full name and an address, a teacher, a course, a chapter, a lesson, one enrolment and one progress row, then read it back with `find(UserCourse.class, new UserCourseId(userId, courseId))`.

Hibernate generated the composite PK for `user_course`, the composite FK from `user_course_lesson` to `user_course`, and a `UNIQUE` on `full_name.user_id`. With `EnumType.STRING` it even created an `enum('ACTIVE','INACTIVE')` column type.
::::

:::tradeoff[`@EmbeddedId` (composite key) or an auto-increment id + unique constraint for a join table with attributes]{level=mid}
| | `@EmbeddedId` + `@MapsId` (`UserCourse`) | Auto-increment id + `UNIQUE(user_id, course_id, lesson_id)` (`UserCourseLesson`) |
| --- | --- | --- |
| Gain | Faithful to the schema, no extra column, primary-key lookups | Simpler entity, other tables point at it with one FK column |
| Cost | An id class with `equals`/`hashCode`; `repository.save()` goes down the `merge` path, one extra SELECT | One more column and one more index |
| Fits when | Rarely referenced by other tables | It has children, or the API addresses it by id |

Either way, **a unique constraint on the FK pair is mandatory**.
:::

:::pitfall[A composite FK to `user_course` doesn't guarantee the lesson belongs to that course]{level=senior}
`lesson_id` only points at `lesson`, so the database doesn't prevent `(user 1, course 1, lesson 99)` when lesson 99 belongs to course 2. Check in the service with one `exists` query before writing.
:::

::::deep[Avoiding the extra SELECT of save(), and letting the database block wrong-course lessons]
- Because the id is assigned up front, `repository.save()` treats the entity as "existing", goes down the `merge` path and fires an extra SELECT before the INSERT. Avoid it with `entityManager.persist`, implementing `Persistable`, or adding `@Version`.
- With the composite key, looking up by `(userId, courseId)` is a primary-key lookup. With an auto-increment id, `save()` goes down the `persist` path and the three columns `(user_id, course_id, lesson_id)` sit in a unique constraint. A surrogate id is an auto-increment id with no business meaning.
- lesson → chapter → course is two hops away, so the FK can't see it. Check in the service: `lesson.getChapter().getCourse().getId().equals(courseId)`, ideally as one `exists` query rather than loading two levels of associations.
- If the database must enforce it: denormalize a `course_id` into `lesson`, add `UNIQUE(id, course_id)` on `lesson`, and give `user_course_lesson` a composite FK `(lesson_id, course_id) → lesson(id, course_id)`. Airtight, but you must keep `lesson.course_id` consistent with its chapter.
::::
::::deep[Two more design choices: account tables and composite PK column order]
:::tradeoff[Separate `user`, `admin` and `teacher` tables, or one account table + roles]{level=mid}
**Real systems usually have one `account` table + a `role` table (or `account_role`), with teacher-specific details in a one-to-one `teacher_profile`.**

- This design uses three tables with almost identical columns (`username`, `password`, `status`, created/updated dates). Upside: each account type can have its own columns freely, and permissions by table are simple.
- Downside: login has to look in three places, `username` is only unique per table (someone who is both a teacher and a learner needs two accounts), and the authentication code is triplicated.

In JPA, shared columns live in a `@MappedSuperclass` (like `BaseEntity`). Real entity inheritance (`@Inheritance`) deserves careful thought, because every strategy has a cost (joining several tables, or NULL-heavy columns).
:::

:::til[Hibernate picks the column order of a composite primary key when it generates the table]{level=senior}
When Hibernate generated the DDL for `UserCourse`, it created `primary key (course_id, user_id)`, not the declared `userId, courseId` order. The column order decides which lookups the index serves: `(course_id, user_id)` is great for "learners of course X" but useless for "courses of user Y".

One more reason to write the schema as migrations (Flyway) instead of relying on `ddl-auto`, and to add an index for the other lookup direction deliberately.
:::
::::

## 2. Returning entities as JSON: infinite recursion, `@JsonIgnore` and DTOs

**Key idea:** `@JsonIgnore` only breaks the cycle; the right fix is mapping entities to DTOs (objects that only carry data out of the API) in the service, while the transaction is open.

### 2.1. The problem: bidirectional relationships send Jackson round in circles

A common demo: `GET /api/v1/users/{id}` returns the `User` entity directly. Jackson walks every getter/field, so with a bidirectional mapping it goes `User → fullName → user → fullName → ...` with no end (Hibernate 6.6, Jackson 2.18):

```text
JsonMappingException: Document nesting depth (1001) exceeds the maximum allowed
(1000, from `StreamWriteConstraints.getMaxNestingDepth()`)
(through reference chain: elearn.FullName["user"]->elearn.User["fullName"]->elearn.FullName["user"]->...)
```

:::pitfall[Returning bidirectional entities from an API makes Jackson recurse forever]{level=mid}
The error only appears while serializing the response, after the transaction has committed, so it's easy to miss when testing the service alone. Spring returns a 500 to the client.
:::

::::deep[Depth limits by Jackson version]
- That demo needs `@JsonIgnore` on `FullName.user` and `Address.users` to work; its JSON has `full_name` nested inside along with an `addresses` list.
- `User.addresses` + `Address.users` cycle just like `User.fullName` + `FullName.user`.
- Jackson 2.16 and later stop at depth 1000 with `Document nesting depth (1001) exceeds the maximum allowed`. Older versions have no such limit, so they report `Infinite recursion (StackOverflowError)`: a `StackOverflowError` wrapped as `JsonMappingException: Infinite recursion (StackOverflowError)`.
- `@JsonIgnore` or `@JsonBackReference` merely break the cycle; the real fix is DTOs.
::::

### 2.2. The quick fix: `@JsonIgnore` on the back-reference

```java
@Entity
@Table(name = "full_name")
public class FullName {
    // ...
    @JsonIgnore
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;
}

@Entity
@Table(name = "address")
public class Address {
    // ...
    @JsonIgnore
    @ManyToMany(mappedBy = "addresses")
    private Set<User> users = new HashSet<>();
}
```

The cycle is broken; the price:

- **One direction is gone from the JSON for good**: `GET /addresses/{id}` can never return the residents.
- **Every other field goes out**: `{"id":1,"username":"johndoe","password":"$2a$10$hash","fullName":{"id":1,"lastName":"Doe"}}`.

:::pitfall[Returning entities from an API leaks the `password` column and every internal column]{level=junior}
An entity maps the **whole** table; even a leaked `password` hash is an incident, since hashes can be cracked offline. `@JsonIgnore` on `password` patches one field and new columns leak automatically; a DTO only lets listed fields out.
:::

::::deep[Why blocking columns one by one doesn't last]
- Both the `User` and `Teacher` entities in this schema have a `password` column.
- Returning an entity returns every column: `password`, internal states, system timestamps.
- Every new column added to the table shows up in the API until someone remembers to block it. With a DTO, adding a column doesn't change the API contract.
::::

### 2.3. Jackson's other options

| Option | `User` JSON (tested) | Notes |
| --- | --- | --- |
| `@JsonIgnore` | `{"id":1,...,"fullName":{"lastName":"Doe"}}` | The reverse direction is gone |
| `@JsonManagedReference` / `@JsonBackReference` | `{"id":1,"fullName":{"lastName":"Doe"}}` | On input, restores the back-reference |
| `@JsonIdentityInfo` | `{"id":1,"fullName":{"id":7,"lastName":"Doe","user":1}}` | Second time, only the id; clients must know the convention |
| DTO (record) | `{"id":1,"username":"johndoe","fullName":{...},"cities":[...]}` | Full control |

:::pitfall[Serializing a Hibernate LAZY proxy fails on `hibernateLazyInitializer`]{level=mid}
An unloaded LAZY association is a **proxy**; Jackson fails with `InvalidDefinitionException: No serializer found for class org.hibernate.proxy.pojo.bytebuddy.ByteBuddyInterceptor`. Don't fix it with EAGER or open-in-view (N+1): map to a DTO in the service and fetch exactly what you need.
:::

::::deep[LAZY proxy details and where the Jackson annotations go]
- A proxy is a stand-in object generated by Hibernate, a class like `Teacher$HibernateProxy`, with an internal `hibernateLazyInitializer` field. Reproduce it with `getReference` followed by serialization. An unloaded `@ManyToOne(fetch = LAZY)` association is the typical case.
- Touch the proxy after the transaction has closed and the error becomes `LazyInitializationException`.
- `@JsonIgnoreProperties({"hibernateLazyInitializer"})` also just hides the error: every response fires uncontrolled extra queries.
- `@JsonIgnore` goes on the back-reference; `@JsonManagedReference` on the parent, `@JsonBackReference` on the child (like `@JsonIgnore` on output); `@JsonIdentityInfo` on both classes; a DTO is a separate response class with no Hibernate involvement.
::::

### 2.4. The right fix: map to DTOs in the service
::::deep[Code: DTO records, service and controller]

```java
public record FullNameResponse(String firstName, String midName, String lastName) {
    static FullNameResponse from(FullName f) {
        return new FullNameResponse(f.getFirstName(), f.getMidName(), f.getLastName());
    }
}

public record AddressResponse(Long id, String country, String city, String district,
                              String street, String addressDetail) {
    static AddressResponse from(Address a) {
        return new AddressResponse(a.getId(), a.getCountry(), a.getCity(), a.getDistrict(),
                                   a.getStreet(), a.getAddressDetail());
    }
}

public record UserResponse(Long id, String username, String nickname, Status status,
                           FullNameResponse fullName, List<AddressResponse> addresses) {
    static UserResponse from(User u) {
        return new UserResponse(u.getId(), u.getUsername(), u.getNickname(), u.getStatus(),
                u.getFullName() == null ? null : FullNameResponse.from(u.getFullName()),
                u.getAddresses().stream().map(AddressResponse::from).toList());
    }
}

public interface UserRepository extends JpaRepository<User, Long> {
    @EntityGraph(attributePaths = {"fullName", "addresses"})   // load it all at once, no N+1
    Optional<User> findWithDetailsById(Long id);
}

@Service
public class UserService {
    private final UserRepository userRepository;
    public UserService(UserRepository userRepository) { this.userRepository = userRepository; }

    @Transactional(readOnly = true)
    public UserResponse get(long id) {
        return userRepository.findWithDetailsById(id)
                .map(UserResponse::from)              // map while the transaction is open
                .orElseThrow(() -> new UserNotFoundException(id));
    }
}

@RestController
@RequestMapping("/api/v1/users")
public class UserController {
    private final UserService userService;
    public UserController(UserService userService) { this.userService = userService; }

    @GetMapping("/{id}")
    public UserResponse get(@PathVariable long id) { return userService.get(id); }
}
```

::::

- The entities need no Jackson annotations; a DTO is a tree with no cycles, and `password` never leaves the service.
- For `snake_case` JSON (`full_name`, `address_detail`): `spring.jackson.property-naming-strategy=SNAKE_CASE` or `@JsonProperty` on the DTO.

:::tradeoff[Breaking the JSON cycle: `@JsonIgnore`, `@JsonBackReference`, `@JsonIdentityInfo` or DTOs]{level=mid}
**Every real API uses DTOs; returning entities is only acceptable in prototypes or internal tools.**

| Option | Gain | Cost |
| --- | --- | --- |
| `@JsonIgnore`, `@JsonManagedReference`/`@JsonBackReference` | Quickest, one annotation | Ties the API to the entity, drops one direction, still exposes columns |
| `@JsonIdentityInfo` | Keeps both directions | JSON is sometimes an object, sometimes an id |
| DTOs | Only needed fields go out, schema changes don't break the API | One more class and mapping function |
:::

::::deep[More on DTOs]
- DTOs mean no proxies or lazy loading during serialization, and each endpoint picks its own JSON shape.
- You can also use DTO projections at the query level, see [part 4](/en/posts/jpa-persistence-context-va-n-plus-1).
::::
::::deep[Upgrading to Jackson 3 (Spring Boot 4)]
:::til[Jackson 3 moved packages, but `@JsonIgnore` stayed where it was]{level=mid}
Spring Boot 4 moves to Jackson 3, whose core changed packages from `com.fasterxml.jackson.core`/`databind` to `tools.jackson.*` (for example `com.fasterxml.jackson.databind.ObjectMapper` became `tools.jackson.databind.ObjectMapper`, usually created through `JsonMapper.builder()`).

The annotations such as `@JsonIgnore`, `@JsonProperty` and `@JsonManagedReference`, however, still live in `com.fasterxml.jackson.annotation`. Annotated DTOs and entities don't need changes when you upgrade; code that uses `ObjectMapper` directly does.
:::
::::

## Exercises

The relationships exercise on the **E-Learning** pet project (a **hotel management** brief with Hotel, Room and Employee works exactly the same way). The full brief is in [Hands-on pet project](/en/posts/pet-project-thuc-hanh); the exercises on entities, repositories and CRUD are in [part 1 of the series](/en/posts/orm-va-jpa).

### Exercise 4: Map the relationships of the E-Learning entities and keep building the APIs

**Task:** add the relationship annotations (1-1, 1-n, n-n) to the entities so they match the foreign keys in the E-Learning schema. Then keep building out the data logic behind the APIs.

::::deep[Solution to Exercise 4: the mapping and three APIs for enrolling, completing a lesson, viewing a user]
**The mapping part:** exactly section 1.3.

- `User` 1-1 `FullName`: `FullName` holds the FK `user_id` (owning side, `unique = true`), `User` has `mappedBy = "user"` with `cascade = ALL` + `orphanRemoval`, because the name belongs to the user.
- `Teacher` 1-n `Course` 1-n `Chapter` 1-n `Lesson`: `@ManyToOne(fetch = LAZY, optional = false)` on the child side, no `REMOVE` cascade from the parent.
- `User` n-n `Address`: `@ManyToMany` + `@JoinTable user_address`, as a `Set`.
- `User` n-n `Course` with attributes: the `UserCourse` entity with `@EmbeddedId` + `@MapsId`.
- Progress: the `UserCourseLesson` entity, with a composite FK `(user_id, course_id)` to `user_course` and a unique constraint on the three columns.

**The API part:** three main operations: enrolling in a course, marking a lesson as done, and viewing a user (section 2.4).

```java
@Service
public class LearningService {
    private final UserRepository userRepository;
    private final CourseRepository courseRepository;
    private final LessonRepository lessonRepository;
    private final UserCourseRepository userCourseRepository;
    private final UserCourseLessonRepository progressRepository;
    private final EntityManager entityManager;

    // constructor injection omitted for brevity

    @Transactional
    public EnrollmentResponse enroll(long userId, long courseId) {
        UserCourseId id = new UserCourseId(userId, courseId);
        if (userCourseRepository.existsById(id)) {
            throw new AlreadyEnrolledException(userId, courseId);          // → 409
        }
        Course course = courseRepository.findById(courseId)
                .filter(c -> c.getStatus() == Status.ACTIVE)
                .orElseThrow(() -> new CourseNotFoundException(courseId)); // → 404
        UserCourse enrollment = new UserCourse(userRepository.getReferenceById(userId), course);
        entityManager.persist(enrollment);   // assigned id: persist instead of save() to skip merge + SELECT
        return EnrollmentResponse.from(enrollment);
    }

    @Transactional
    public void completeLesson(long userId, long courseId, long lessonId) {
        UserCourse enrollment = userCourseRepository.findById(new UserCourseId(userId, courseId))
                .orElseThrow(() -> new NotEnrolledException(userId, courseId));
        if (!lessonRepository.existsByIdAndChapterCourseId(lessonId, courseId)) {
            throw new LessonNotInCourseException(lessonId, courseId);     // lesson isn't part of this course
        }
        UserCourseLesson progress = progressRepository
                .findByUserCourseAndLessonId(enrollment, lessonId)
                .orElseGet(() -> progressRepository.save(
                        new UserCourseLesson(enrollment, lessonRepository.getReferenceById(lessonId))));
        progress.complete();                 // dirty checking issues the UPDATE on commit
        enrollment.markInProgress();         // START → PROCESSING
    }
}

public interface LessonRepository extends JpaRepository<Lesson, Long> {
    boolean existsByIdAndChapterCourseId(Long lessonId, Long courseId);   // lesson.chapter.course.id
}

public interface UserCourseLessonRepository extends JpaRepository<UserCourseLesson, Long> {
    Optional<UserCourseLesson> findByUserCourseAndLessonId(UserCourse userCourse, Long lessonId);
}
```

Notes:

- `existsById` before inserting still races when two requests arrive together. The `(user_id, course_id)` primary key is the last line of defence: catch `DataIntegrityViolationException` (or `EntityExistsException`) and return 409.
- `existsByIdAndChapterCourseId` is a derived query that walks `lesson.chapter.course.id`, which is exactly the check the composite FK can't do (the last pitfall in section 1.3).
- `completeLesson` doesn't call `save` for an existing `progress`: the entity is managed, so dirty checking writes it (see [part 4](/en/posts/jpa-persistence-context-va-n-plus-1)).

What a senior would add:

- Move `user_course.status` to `DONE` once the number of `DONE` lessons equals the course's lesson count (a `COUNT` query or a stored counter updated atomically).
- Add a `(course_id)` index on `user_course` for "learners of a course".
- Write integration tests against MySQL with Testcontainers, because H2 doesn't catch every difference in `enum` types and keywords.
::::

## Remember

- [ ] Pick the mapping for each relationship; User–Course has attributes, so no `@ManyToMany`.
- [ ] `repository.save()` with `@EmbeddedId` fires an extra SELECT; avoid it with `persist`, `Persistable` or `@Version`.
- [ ] The composite FK to `user_course` blocks writes without enrolment, not wrong-course lessons.
- [ ] Avoid the names `order`, `user`; store enums with `EnumType.STRING`.
- [ ] Returning entities: infinite recursion, leaked `password`, LAZY proxy errors.
- [ ] `@JsonIgnore` only breaks the cycle; real APIs return DTOs.
## Useful phrases for interviews

- "The enrolment table has its own columns, so I mapped it as an entity with an embedded id instead of a many-to-many."
- "With @MapsId, the two foreign keys double as the composite primary key."
- "`order` is a reserved word, so I renamed the column to `sort_order` before it reached production."
- "The recursion only showed up during serialization, after the transaction had already committed."
- "@JsonIgnore breaks the cycle, but it still leaks every other column, including the password hash."
- "Controllers only ever see DTOs; the mapping happens in the service while the transaction is still open."
- "The composite foreign key guarantees the enrolment exists, but not that the lesson belongs to that course, so the service checks that too."
- "I'd rather have one account table with roles than three nearly identical user tables."

Next up: [ORM and JPA part 4: the persistence context, dirty checking and N+1](/en/posts/jpa-persistence-context-va-n-plus-1).
