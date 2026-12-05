---
title: "ORM and JPA: mapping the E-Learning schema, DTOs and JSON recursion"
description: "Building an E-Learning schema (user, full_name, course, chapter, lesson, user_course, user_course_lesson, address), mapping every relationship to JPA with @EmbeddedId and composite foreign keys, then fixing JSON recursion when returning bidirectional entities: @JsonIgnore, @JsonBackReference, @JsonIdentityInfo and DTOs."
date: 2026-11-17
area: database
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [jpa, embedded-id, composite-key, jackson-recursion, json-ignore, dto]
---

> **ORM and JPA** series: [1. Entities and repositories](/en/posts/orm-va-jpa) · [2. Entity relationships](/en/posts/jpa-quan-he-va-persistence-context) · **3. The E-Learning schema, DTOs, JSON** · [4. Persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1) · [5. JPQL, @Transactional, locking](/en/posts/orm-va-jpa-phan-2)

:::summary
```mermaid
erDiagram
  USERS ||--o| FULL_NAME : has
  USERS ||--o{ USER_COURSE : enrolls
  COURSE ||--o{ USER_COURSE : "enrolled by"
  COURSE ||--o{ CHAPTER : contains
  CHAPTER ||--o{ LESSON : contains
  USER_COURSE ||--o{ USER_COURSE_LESSON : tracks
```

- 1-1 User–FullName: the FK `user_id` lives in `full_name`, so `FullName` is the **owning side**, with `unique = true`.
- A **pure** n-n (User–Address) uses `@ManyToMany`; an n-n **with attributes** (`rating`, `status`) becomes the `UserCourse` entity.
- `UserCourse` uses `@EmbeddedId` + `@MapsId`: the two key columns are also the two FKs.
- Avoid names like `order` and `user`; store enums as strings.
- Returning entities from the API makes Jackson loop forever and leaks `password`; fix it with **DTOs**.

**Read on if:** you're mapping a real schema to JPA, or have hit `Document nesting depth (1001) exceeds the maximum`.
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

## 1. The problem

`GET /api/v1/users/{id}` returns the `User` entity directly. Jackson walks `User → fullName → user → fullName → ...` until it throws `Document nesting depth (1001) exceeds the maximum allowed`, and the client gets a 500. After a `@JsonIgnore` fix, the response still contains the learner's hashed **`password`**.

## 2. Key idea

The E-Learning schema has 11 tables: `user`, `teacher`, the chain `course → chapter → lesson`, an enrolment table `user_course` with attributes, and a progress table `user_course_lesson`.

| Relationship | Mapping |
| --- | --- |
| User 1-1 FullName | `FullName` holds FK `user_id`, `unique = true`; `User` has `mappedBy = "user"` |
| User n-n Address (pure) | `@ManyToMany` + `@JoinTable user_address`, using a `Set` |
| Course → Chapter → Lesson | `@ManyToOne(fetch = LAZY, optional = false)` on the child, no cascade `REMOVE` |
| User n-n Course (with `rating`, `status`) | the `UserCourse` entity, `@EmbeddedId` + `@MapsId` |
| Per-lesson progress | the `UserCourseLesson` entity: auto id, `UNIQUE` on the three columns, composite FK to `user_course` |

`@ManyToMany` only manages two FK columns, so a join table with extra columns must be its own entity. Shared columns (`created_date`, `updated_date`) go in a `@MappedSuperclass`. `ORDER` is a keyword in every DBMS and `USER` is one in PostgreSQL and H2: rename to `sort_order` and `users`.

### 2.1 What goes out through the API?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| DTO (record) mapped in the service | the default | it's never wrong |
| `@JsonIgnore` on the inverse side | demos, a few-minute patch | real APIs: still leaks sensitive fields, locks the response shape to the entity |
| `@JsonManagedReference` / `@JsonBackReference` | avoid | same drawbacks, harder to read |
| Spring Data projection interfaces | reading a few columns | complex mapping logic |

Map to DTOs **in the service while the transaction is open**, so LAZY relationships can be read without `open-in-view`.

## 3. In Java

An n-n with attributes: the composite key is also the two FKs.

```java
@Embeddable
public record UserCourseId(Long userId, Long courseId) implements Serializable {}

@Entity
@Table(name = "user_course")
public class UserCourse extends BaseEntity {
    @EmbeddedId private UserCourseId id;

    @MapsId("userId")   @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "user_id")
    private User user;
    @MapsId("courseId") @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "course_id")
    private Course course;

    private Integer rating;
    @Enumerated(EnumType.STRING) private EnrollmentStatus status;
}

public record UserResponse(Long id, String username, String fullName) {}   // no password
// service: return new UserResponse(u.getId(), u.getUsername(), u.getFullName().display());
```

Records can be `@Embeddable` since Hibernate 6.2. Other languages: TypeORM and Prisma (Node.js) also advise against returning entities from APIs.

::::deep[Two key choices and an FK constraint that can't catch everything]
| | `@EmbeddedId` + `@MapsId` (`UserCourse`) | Auto id + `UNIQUE` (`UserCourseLesson`) |
| --- | --- | --- |
| Gain | matches the schema, lookup by primary key | simpler entity, other tables reference it with one column |
| Cost | an id class with `equals`/`hashCode`; `save()` goes through `merge`, one extra SELECT | one more column and index |

Either way, **a unique constraint on the FK pair is mandatory**.

The composite FK `(user_id, course_id)` from `user_course_lesson` to `user_course` blocks progress for courses the user isn't enrolled in, but **doesn't** guarantee the lesson belongs to that course: `lesson_id` only points at `lesson`. Check in the service with an `exists` query before writing, or denormalise a `course_id` into `lesson` so the DB can enforce it.
::::

## 4. Working with AI

**Hand to AI:** generating entities from DDL, generating DTOs and mappers, tests that serialise responses.

**Check in AI-written code:**

- [ ] Controllers don't return entities; responses are DTOs without `password`, tokens or internal fields.
- [ ] Join tables with extra columns are their own entity, not `@ManyToMany`.
- [ ] Ids are `Long`; `@ManyToOne` relationships are `LAZY`.
- [ ] Enums are stored with `EnumType.STRING`; no column named `order`, no table named `user`.
- [ ] Join tables have a unique constraint on the FK pair.

## 5. Exercises

### Exercise 1: Review a JSON-loop fix

The AI fixed the `nesting depth` error with `@JsonIgnore` on `FullName.user`, saying "fixed, response OK". Do you approve? Name a test that proves what's still wrong.

::::deep[Solution to Exercise 1]
No. `@JsonIgnore` breaks the loop, but the entity still goes out whole: `password`, internal `status`, and every field added later leak. The response shape is tied to the entity, so changing a column changes the API.

Test: call `GET /api/v1/users/1` through MockMvc and assert the JSON has **no** `password` key. It fails with the AI's fix.

Fix: `record UserResponse(Long id, String username, String fullName)`, mapped in the service while the transaction is open. Drop the `@JsonIgnore`, since the entity no longer reaches Jackson.
::::

### Exercise 2: Choose a mapping for enrolments

`user_course` has `user_id`, `course_id`, `rating`, `review`, `status`. The AI suggests a `@ManyToMany Set<Course> courses` on `User` "to keep it simple". Decide, explain, and say when `@ManyToMany` is right.

::::deep[Solution to Exercise 2]
Not `@ManyToMany`: it only manages the two FK columns and can't read or write `rating`, `review`, `status`. Map it as a `UserCourse` entity with `@EmbeddedId` + `@MapsId` (section 3), or an auto id plus `UNIQUE(user_id, course_id)` if other tables need to reference it.

`@ManyToMany` is right for pure join tables with only two FK columns, like `user_address`. If extra columns might come later, make it an entity from the start: changing later is a big refactor.
::::

## Summary

- The owning side holds the FK; 1-1 adds `unique = true`.
- An n-n with attributes is its own entity with `@EmbeddedId` + `@MapsId`.
- A unique constraint on the FK pair is mandatory.
- Avoid names like `order` and `user`; store enums as strings.
- Never return entities from the API; map to DTOs in the service.

Read more: [Part 4: Persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1).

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
