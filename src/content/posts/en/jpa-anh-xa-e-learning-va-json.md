---
title: "ORM and JPA: mapping the E-Learning schema, DTOs and JSON recursion"
description: "Return the User entity straight from the API and Jackson goes in circles until it fails; break the circle and the password shows up in the response. We fix it with a DTO, then map the rest of the E-Learning schema: an enrollment table with ratings, a composite key, and a mistake no foreign key catches."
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
Return entities that point at each other and Jackson goes round forever; `@JsonIgnore` breaks the circle, but every other column still leaks. Copy into a DTO inside the service and return that. A join table with columns of its own, such as a rating, has to be an entity; keep `@ManyToMany` for join tables that hold nothing but two keys.
:::

::::sheet
### Relationships in the E-Learning schema
The 1-n chain Teacher → Course → Chapter → Lesson puts `@ManyToOne(fetch = LAZY)` on the child entity and does not cascade `REMOVE`.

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

### Choosing a JPA mapping by relationship type
The side that holds the foreign key (FK) is the **owning side**. Use `@ManyToMany` when the join table has only two keys. If it has more columns, such as `rating`, make it an entity.

| Relationship | Mapping |
| --- | --- |
| User 1-1 FullName | `FullName` holds the FK, `unique = true` |
| User n-n Address | `@ManyToMany` + `@JoinTable`, a `Set` |
| User n-n Course | Entity `UserCourse`, `@EmbeddedId` |

### Composite keys with @EmbeddedId and @MapsId
**`@EmbeddedId`** declares a two-column primary key, and **`@MapsId`** says those columns are also the two FKs. Because the id is set before saving, `save()` calls merge and runs an extra SELECT.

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

### Column names, enums and foreign keys to fix
The composite FK to `user_course` stops users who aren't enrolled from recording progress, but it does not guarantee that the lesson belongs to that course.

- Fix the typos `Tearcher`, `Lession`, `SLICE`
- Don't use the names `order` and `user`, which are SQL keywords
- Store enums as strings with `EnumType.STRING`
- Check in the service that the lesson belongs to the course

### Returning DTOs instead of entities as JSON
Entities that point at each other make Jackson recurse forever, and returning an entity leaks its `password` column too. Copy the data into a **DTO** in the service while the transaction is open.

| Approach | Result |
| --- | --- |
| `@JsonIgnore` | No loop, one side missing, other columns still leak |
| `@JsonIdentityInfo` | No loop, repeat visits write only the id |
| DTO (record) | Only the fields you declare |

### Remember
- A join table with extra columns becomes its own entity.
- In a 1-1, the owning side holds the FK, with a unique constraint.
- Rename `order` and `user` to avoid SQL keywords.
- APIs return DTOs, never entities.
### Interview points
- Why not return entities from an API? → It leaks columns, can loop forever and ties the API to the schema.
- How do you map an n-n with rating and status? → As its own entity with two `@ManyToOne`s.
- What's the `ByteBuddyInterceptor` error? → Jackson is serializing a LAZY proxy that was never loaded.
### Common mistakes
- Returning bidirectional entities, so Jackson loops and the client gets a 500.
- Adding `@JsonIgnore` and assuming `password` no longer leaks.
- Assuming the composite FK guarantees the lesson belongs to the course.
::::

You have written the entities for an online learning site, started the application, and called `GET /api/v1/users/1`. Back comes a 500, with this in the log:

```text
Document nesting depth (501) exceeds the maximum allowed (500, ...)
(through reference chain: User["fullName"]->FullName["user"]->User["fullName"]->FullName["user"]->...
```

`User` has a `fullName`, and `FullName` points back at its `user`. Jackson keeps following fields, from the person to the name and back to the same person. Spring Boot 4 uses Jackson 3, which stops at 500 levels; Jackson 2 went on to 1,000.

## Use a DTO instead of the entity to keep passwords out of JSON

Search the web and the first answer is to put `@JsonIgnore` on `FullName.user`. Call it again and you get JSON. Scroll down and there is a `password` in it, hashed, but still a student's password.

`@JsonIgnore` skips one field. The entity still goes out whole, including any column somebody adds next year. And from now on, renaming a database column changes your API. `@JsonManagedReference` with `@JsonBackReference` is the same thing written differently.

Use a DTO to declare exactly which fields the API returns:

```java
public record UserResponse(Long id, String username, String fullName) {}   // no password
// service: return new UserResponse(u.getId(), u.getUsername(), u.getFullName().display());
```

Copy inside the service, while the transaction is open, because `fullName` may not have been loaded yet. That also lets you turn off `spring.jpa.open-in-view`, and since the entity never reaches Jackson, `@JsonIgnore` isn't needed any more. Add a test that calls the API through MockMvc and checks that the JSON has no `password`; the `@JsonIgnore` fix goes red on it.

## Put @ManyToOne on the entity that holds the foreign key

With the API done, back to the schema:

```mermaid
erDiagram
  USERS ||--o| FULL_NAME : has
  USERS ||--o{ USER_COURSE : enrolls
  COURSE ||--o{ USER_COURSE : "enrolled by"
  COURSE ||--o{ CHAPTER : contains
  CHAPTER ||--o{ LESSON : contains
  USER_COURSE ||--o{ USER_COURSE_LESSON : tracks
```

For each line, ask which table has the foreign key column. That table's entity owns the relationship, and the other side declares `mappedBy` and is read-only. `full_name` has the `user_id` column, so `FullName` owns it, with `unique = true` so each person has one name. For chapters in a course and lessons in a chapter, put `@ManyToOne(fetch = FetchType.LAZY)` on the child. `@ManyToOne` loads eagerly by default, so `LAZY` has to be written out.

Before running it, change a few names. `order` is an SQL keyword everywhere and `user` is one in PostgreSQL and H2, so use `sort_order` and `users`. Store enums as text with `EnumType.STRING`. If they are stored by position, inserting one value in the middle of the enum changes the meaning of the old data.

## Use @EmbeddedId for an enrollment table with ratings

Students and courses are many-to-many, so an AI will often suggest `@ManyToMany Set<Course> courses` to keep it short. But the `user_course` table also has `rating` and `status`, while `@ManyToMany` knows only the two key columns, with nowhere to read or write a rating. When a join table has columns of its own, make it an entity:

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
```

`@EmbeddedId` is a primary key made of two columns. `@MapsId` says those two columns are also the two foreign keys, so the table doesn't end up with two redundant ones. A record as the key comes with `equals` and `hashCode`; Hibernate has allowed it since 6.2.

This has one small drawback. The id exists before the row is saved, so Spring Data's `save()` takes it for an existing row and runs an extra `SELECT` to look for it. When other tables need to point at the table, I use an auto-generated id to keep things short, plus `UNIQUE (user_id, course_id)` so nobody enrolls in the same course twice. And `@ManyToMany` is still right for a table with just two keys, such as users and addresses.

## Exercises

### Exercise 1: Check the foreign keys of user_course_lesson

`user_course_lesson` records progress on each lesson. The AI writes the constraints below and concludes: "The foreign keys guarantee that a student can only record progress on lessons of a course they're enrolled in, so the service doesn't need to check." Find a wrong row that the database still accepts.

```sql
CREATE TABLE user_course_lesson (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id   BIGINT NOT NULL,
  course_id BIGINT NOT NULL,
  lesson_id BIGINT NOT NULL REFERENCES lesson (id),
  UNIQUE (user_id, course_id, lesson_id),
  FOREIGN KEY (user_id, course_id) REFERENCES user_course (user_id, course_id)
);
```

::::deep[Solution to Exercise 1]
Student 1 is enrolled in course 1. Lesson 91 belongs to course 2. Insert `(1, 1, 91)`: the pair `(1, 1)` is in `user_course`, lesson 91 is in `lesson`, so both foreign keys are satisfied. The student has just completed, in course 1, a lesson of course 2, and their progress can go past 100%.

The two foreign keys check two separate things, and neither checks which course lesson 91 belongs to. The lightest fix is an `exists` query in the service that goes from the lesson up to its chapter and course before writing. For the database to enforce it, copy `course_id` into `lesson`, declare `UNIQUE (id, course_id)`, and point `(lesson_id, course_id)` at that pair.

What this mistake does to a real dashboard is in [the post on SQL for the E-Learning database](https://steelreed.com/en/posts/bai-tap-sql-e-learning/).
::::

## Useful phrases for interviews

- "The enrolment table has its own columns, so I mapped it as an entity with an embedded id instead of a many-to-many."
- "With @MapsId, the two foreign keys double as the composite primary key."
- "`order` is a reserved word, so I renamed the column to `sort_order` before it reached production."
- "The recursion only showed up during serialization, after the transaction had already committed."
- "@JsonIgnore breaks the cycle, but it still leaks every other column, including the password hash."
- "Controllers only ever see DTOs; the mapping happens in the service while the transaction is still open."
- "The composite foreign key guarantees the enrolment exists, but not that the lesson belongs to that course, so the service checks that too."
- "I'd rather have one account table with roles than three nearly identical user tables."
