---
title: "ORM and JPA: mapping the E-Learning schema, DTOs and JSON recursion"
description: "Rebuilding the course's E-Learning schema (user, full_name, course, chapter, lesson, user_course, user_course_lesson, address), mapping every relationship to JPA with @EmbeddedId and composite foreign keys, then fixing JSON recursion when returning bidirectional entities: @JsonIgnore, @JsonBackReference, @JsonIdentityInfo and DTOs."
date: 2026-11-17
area: database
level: mid
kind: practice
series: backend-fundamentals
tags: [jpa, embedded-id, composite-key, jackson-recursion, json-ignore, dto]
---

> **ORM and JPA** series: [1. Entities and repositories](/en/posts/orm-va-jpa) · [2. Entity relationships](/en/posts/jpa-quan-he-va-persistence-context) · **3. The E-Learning schema, DTOs, JSON** · [4. Persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1) · [5. JPQL, @Transactional, locking](/en/posts/orm-va-jpa-phan-2)

[Part 2](/en/posts/jpa-quan-he-va-persistence-context) explained each kind of relationship on a trimmed-down model. This part applies them to **the real schema of the course's E-Learning pet project**: eleven tables, three sets of statuses, a many-to-many with attributes and a progress table with a composite key. The second half deals with the problem that shows up the moment you return those entities from an API: Jackson recursing forever on bidirectional relationships, why the slides reach for `@JsonIgnore`, and why the right fix is a DTO.

Read [part 1](/en/posts/orm-va-jpa) (entities, repositories, layers) and [part 2](/en/posts/jpa-quan-he-va-persistence-context) (owning side, `mappedBy`, cascades) first. I ran every mapping in this post on Hibernate 6.6 with H2.

## 1. The course's E-Learning schema and how to map it to JPA

[Part 2](/en/posts/jpa-quan-he-va-persistence-context) uses a trimmed-down design to explain each kind of relationship. The second ORM lesson, though, presents the **full design** of the E-Learning pet project, and the homework asks you to map exactly that. This section rebuilds the schema and picks a JPA mapping for each relationship. (SQL queries on the same model are in the [SQL JOIN and GROUP BY exercises](/en/posts/bai-tap-sql-join-group-by).)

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

### 1.2. What to fix when following the slides

- Typos on the diagram: the "Tearcher" table and "tearcher_id" column (should be `teacher`, `teacher_id`), the note's "User_Course_Lession" and "Lession" (should be `lesson`), and the lesson type "SLICE" (should be `SLIDE`). Copy them as-is and your table names, column names and enum constants are wrong from day one; fixing them later is a migration.
- Two names clash with SQL keywords; see the block below.

:::pitfall[A column named `order` and a table named `user` clash with SQL keywords]{level=junior}
The course's E-Learning design has an `order` column (chapter and lesson ordering) and a `user` table. `ORDER` is a reserved word in every DBMS, so `CREATE TABLE chapter (..., order INT)` or the SELECTs Hibernate generates fail with a syntax error. `USER` is reserved in PostgreSQL and H2 (not in MySQL), so `@Table(name = "user")` works on MySQL but breaks as soon as you test with H2 or move to PostgreSQL. The simplest fix is renaming: `sort_order` (or `position`) and `users`. You can keep the names and quote them (`@Column(name = "\"order\"")`, or `hibernate.globally_quoted_identifiers=true`), but then every hand-written SQL statement has to quote them too.
:::

### 1.3. Mapping each table

The shared columns (`created_date`, `updated_date`) go into a `@MappedSuperclass`, and each fixed value set is an enum stored as a string:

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

**User – FullName (one-to-one)**: the FK `user_id` lives on `full_name` (the dependent side), so `FullName` is the owning side, with `unique = true` so the database really blocks a second `full_name` for the same user. **User – Address (plain many-to-many)**: `@ManyToMany` + `@JoinTable user_address`, as a `Set`.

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

Compared with the slides' code: the slides use `private int id` and `fetch = FetchType.EAGER` on the `User` side. Prefer `Long` (a `null` id unambiguously means "not saved yet") and LAZY on the owning side; the inverse side of a `@OneToOne` is still loaded eagerly (see the pitfall in section 1.4 of [part 2](/en/posts/jpa-quan-he-va-persistence-context)), so if the API rarely needs the full name you can drop the `fullName` field from `User` altogether.

**Teacher – Course – Chapter – Lesson (a chain of one-to-manys)**: each child table holds the FK to its parent with `@ManyToOne(fetch = LAZY, optional = false)`. The parent declares a collection only when navigation really needs it, and never cascades `REMOVE`.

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

**User – Course (many-to-many with attributes)**: `user_course` has `rating`, `review` and `status`, so `@ManyToMany` **won't do**. Map it as a `UserCourse` entity with a composite `@EmbeddedId`, plus `@MapsId` so the two key columns are also the two FKs:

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

**Per-lesson progress (`user_course_lesson`)**: I use an auto-increment id as the primary key and keep the slides' three columns in a unique constraint. The composite FK `(user_id, course_id)` points at `user_course`, so the database also refuses progress rows for a course the user never enrolled in:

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

I ran this mapping on Hibernate 6.6 with H2 (MySQL mode): create a user with a full name and an address, a teacher, a course, a chapter, a lesson, one enrolment and one progress row, then read it back with `find(UserCourse.class, new UserCourseId(userId, courseId))`. Hibernate generated the composite PK for `user_course`, the composite FK from `user_course_lesson` to `user_course`, a `UNIQUE` on `full_name.user_id`, and, with `EnumType.STRING`, even an `enum('ACTIVE','INACTIVE')` column type.

:::tradeoff[`@EmbeddedId` (composite key) or an auto-increment id + unique constraint for a join table with attributes]{level=mid}
`UserCourse` uses `@EmbeddedId` + `@MapsId`: faithful to the slides' schema, no extra column, and looking up by `(userId, courseId)` is a primary-key lookup. The cost: you write an id class with `equals`/`hashCode`, and because the id is assigned up front, Spring Data's `repository.save()` treats the entity as "existing" and goes down the `merge` path, firing an extra SELECT before the INSERT (use `entityManager.persist`, implement `Persistable`, or add `@Version` to avoid it). `UserCourseLesson` uses an auto-increment id + `UNIQUE(user_id, course_id, lesson_id)`: a simpler entity, `save()` goes down the `persist` path, and other tables can point at it with a single FK column; the price is one more column and one more index. My rule: a join table rarely referenced by other tables gets a composite key; a table that will have children or is addressed by id through the API gets a surrogate id. Either way, **a unique constraint on the FK pair is mandatory**.
:::

:::tradeoff[Separate `user`, `admin` and `teacher` tables, or one account table + roles]{level=mid}
The slides use three tables with almost identical columns (`username`, `password`, `status`, created/updated dates). Upside: each account type can have its own columns freely, and permissions by table are simple. Downside: login has to look in three places, `username` is only unique per table (someone who is both a teacher and a learner needs two accounts), and the authentication code is triplicated. Real systems usually have **one `account` table** + a `role` table (or `account_role`), with teacher-specific details in a one-to-one `teacher_profile`. In JPA, shared columns can live in a `@MappedSuperclass` (like `BaseEntity` above); real entity inheritance (`@Inheritance`) deserves careful thought, because every strategy has a cost (joining several tables, or NULL-heavy columns).
:::

:::pitfall[A composite FK to `user_course` doesn't guarantee the lesson belongs to that course]{level=senior}
The FK `(user_id, course_id) → user_course` stops you from recording progress without an enrolment, but `lesson_id` only points at `lesson`. Nothing in the database prevents a row `(user 1, course 1, lesson 99)` when lesson 99 belongs to course 2, because lesson → chapter → course is two hops away. Options: check in the service before writing (`lesson.getChapter().getCourse().getId().equals(courseId)`, ideally as one `exists` query rather than loading two levels of associations); or, if the database must enforce it, denormalize a `course_id` into `lesson`, add `UNIQUE(id, course_id)` on `lesson`, and give `user_course_lesson` a composite FK `(lesson_id, course_id) → lesson(id, course_id)`. The second option is airtight, but you must keep `lesson.course_id` consistent with its chapter.
:::

:::til[Hibernate picks the column order of a composite primary key when it generates the table]{level=senior}
When Hibernate generated the DDL for `UserCourse`, it created `primary key (course_id, user_id)`, not the declared `userId, courseId` order. The column order of a composite PK decides which lookups the index serves: `(course_id, user_id)` is great for "learners of course X" but useless for "courses of user Y". One more reason to write the schema as migrations (Flyway) instead of relying on `ddl-auto`, and to add an index for the other lookup direction deliberately.
:::

## 2. Returning entities as JSON: infinite recursion, `@JsonIgnore` and DTOs

### 2.1. The problem: bidirectional relationships send Jackson round in circles

In the slides' demo, the `GET /api/v1/users/{id}` controller returns the `User` entity directly, and the JSON has `full_name` nested inside along with an `addresses` list. To make that work, the slides put `@JsonIgnore` on `FullName.user` and `Address.users`. Here's why: Jackson serializes by walking every getter/field. With the bidirectional mapping from section 1.3 it goes `User → fullName → user → fullName → ...` with no end.

I reproduced exactly that (Hibernate 6.6, Jackson 2.18, the section 1.3 entities without `@JsonIgnore`). The result:

```text
JsonMappingException: Document nesting depth (1001) exceeds the maximum allowed
(1000, from `StreamWriteConstraints.getMaxNestingDepth()`)
(through reference chain: elearn.FullName["user"]->elearn.User["fullName"]->elearn.FullName["user"]->...)
```

Older Jackson versions have no such depth limit, so the error surfaces as a `StackOverflowError`, wrapped as `JsonMappingException: Infinite recursion (StackOverflowError)`. Either way, Spring returns a 500 to the client.

:::pitfall[Returning bidirectional entities from an API makes Jackson recurse forever]{level=mid}
When `User` has `fullName` and `FullName` has `user` (or `User.addresses` and `Address.users`), Jackson serializes `User → fullName → user → fullName → ...` forever. Jackson 2.16 and later stop at depth 1000 with `JsonMappingException: Document nesting depth (1001) exceeds the maximum allowed`; older versions report `Infinite recursion (StackOverflowError)`. The error only appears while serializing the response, after the service has finished and the transaction has committed, so it's easy to miss when you test the service on its own. The real fix is not to expose entities at all and map to DTOs; `@JsonIgnore` or `@JsonBackReference` merely break the cycle.
:::

### 2.2. The slides' fix: `@JsonIgnore` on the back-reference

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

The cycle is broken: serializing `User` includes `fullName`, but `fullName` no longer contains `user`. The price:

- **One direction is gone from the JSON for good.** A `GET /addresses/{id}` endpoint can never return the residents, even when that screen needs them.
- **Every other field of the entity is exposed.** When I ran the `@JsonIgnore` version, the JSON was `{"id":1,"username":"johndoe","password":"$2a$10$hash","fullName":{"id":1,"lastName":"Doe"}}`. Both the `User` and `Teacher` entities in the slides have a `password` column.

:::pitfall[Returning entities from an API leaks the `password` column and every internal column]{level=junior}
An entity maps the **whole** table, so returning it from a controller returns every column: `password` (even a hash leaking is a security incident, since it can be cracked offline), internal states, system timestamps. `@JsonIgnore` on `password` patches one field, but every new column added to the table automatically shows up in the API until someone remembers to block it. A DTO works the other way round: only the fields you list go out, and adding a column to the table doesn't change the API contract.
:::

### 2.3. Jackson's other options

| Option | Where it goes | `User` JSON (tested) | Notes |
| --- | --- | --- | --- |
| `@JsonIgnore` | On the back-reference | `{"id":1,...,"fullName":{"lastName":"Doe"}}` | Simple; the reverse direction is gone |
| `@JsonManagedReference` / `@JsonBackReference` | `@JsonManagedReference` on the parent, `@JsonBackReference` on the child | `{"id":1,"fullName":{"lastName":"Doe"}}` | Like `@JsonIgnore` on output, but on input Jackson restores the back-reference |
| `@JsonIdentityInfo` | On both classes | `{"id":1,"fullName":{"id":7,"lastName":"Doe","user":1}}` | The second time it meets the same object it writes only the id; clients must understand that convention |
| DTO (record) | A separate response class | `{"id":1,"username":"johndoe","fullName":{...},"cities":[...]}` | Full control, no Hibernate involvement |

Another error with the same root cause, common when returning entities with LAZY associations:

:::pitfall[Serializing a Hibernate LAZY proxy fails on `hibernateLazyInitializer`]{level=mid}
An unloaded `@ManyToOne(fetch = LAZY)` association is a **proxy** generated by Hibernate (a class like `Teacher$HibernateProxy`). When Jackson serializes it, it hits the internal `hibernateLazyInitializer` field and fails with `InvalidDefinitionException: No serializer found for class org.hibernate.proxy.pojo.bytebuddy.ByteBuddyInterceptor` (I reproduced it with `getReference` followed by serialization). If the proxy is touched after the transaction has closed, the error becomes `LazyInitializationException`. Don't "fix" it with `@JsonIgnoreProperties({"hibernateLazyInitializer"})`, EAGER or open-in-view: the error goes away, but every response now fires uncontrolled extra queries (N+1). Map to a DTO inside the service while the transaction is open, and fetch exactly what you need.
:::

### 2.4. The right fix: map to DTOs in the service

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

The entities no longer need any Jackson annotations, the bidirectional relationships stop mattering because a DTO is a tree with no cycles, and `password` never leaves the service. If you want `snake_case` JSON like the slides' example (`full_name`, `address_detail`), set `spring.jackson.property-naming-strategy=SNAKE_CASE` or put `@JsonProperty` on the DTO fields.

:::tradeoff[Breaking the JSON cycle: `@JsonIgnore`, `@JsonBackReference`, `@JsonIdentityInfo` or DTOs]{level=mid}
`@JsonIgnore` and the `@JsonManagedReference`/`@JsonBackReference` pair are the quickest fix (one annotation), but they tie the API format to the entity, drop one direction of the relationship from every response, and still expose every other column. `@JsonIdentityInfo` keeps both directions but produces awkward JSON (sometimes an object, sometimes an id). DTOs cost one more class and one mapping function per response, and in return: only the needed fields go out, schema changes don't break the API, there are no proxies or lazy loading during serialization, and each endpoint picks its own JSON shape. I only accept returning entities in prototypes or internal tools; every real API uses DTOs (or DTO projections at the query level, see [part 4](/en/posts/jpa-persistence-context-va-n-plus-1)).
:::

:::til[Jackson 3 moved packages, but `@JsonIgnore` stayed where it was]{level=mid}
Spring Boot 4 moves to Jackson 3, whose core changed packages from `com.fasterxml.jackson.core`/`databind` to `tools.jackson.*` (for example `com.fasterxml.jackson.databind.ObjectMapper` became `tools.jackson.databind.ObjectMapper`, usually created through `JsonMapper.builder()`). The annotations such as `@JsonIgnore`, `@JsonProperty` and `@JsonManagedReference`, however, still live in `com.fasterxml.jackson.annotation`, so annotated DTOs and entities don't need changes when you upgrade; code that uses `ObjectMapper` directly does.
:::

## Exercises

The relationships exercise from the ORM lessons, on the **E-Learning** pet project (another edition of the course uses a **hotel management** brief with Hotel, Room and Employee; the approach is identical). The full brief is in [Hands-on pet project](/en/posts/pet-project-thuc-hanh); the exercises on entities, repositories and CRUD are in [part 1 of the series](/en/posts/orm-va-jpa).

### Exercise 4: Map the relationships of the E-Learning entities and keep building the APIs

**Task (paraphrased):** add the relationship annotations (1-1, 1-n, n-n) to the entities so they match the foreign keys in the E-Learning schema, then keep building out the data logic behind the APIs.

**Solution, the mapping part:** exactly section 1.3.

- `User` 1-1 `FullName`: `FullName` holds the FK `user_id` (owning side, `unique = true`), `User` has `mappedBy = "user"` with `cascade = ALL` + `orphanRemoval`, because the name belongs to the user.
- `Teacher` 1-n `Course` 1-n `Chapter` 1-n `Lesson`: `@ManyToOne(fetch = LAZY, optional = false)` on the child side, no `REMOVE` cascade from the parent.
- `User` n-n `Address`: `@ManyToMany` + `@JoinTable user_address`, as a `Set`.
- `User` n-n `Course` with attributes: the `UserCourse` entity with `@EmbeddedId` + `@MapsId`.
- Progress: the `UserCourseLesson` entity, with a composite FK `(user_id, course_id)` to `user_course` and a unique constraint on the three columns.

**Solution, the API part:** the three main operations built on these relationships: enrolling in a course, marking a lesson as done, and viewing a user (section 2.4).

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

What a senior would add: move `user_course.status` to `DONE` once the number of `DONE` lessons equals the course's lesson count (a `COUNT` query or a stored counter updated atomically); add a `(course_id)` index on `user_course` for "learners of a course"; write integration tests against MySQL with Testcontainers, because H2 doesn't catch every difference in `enum` types and keywords.

## Interview questions

### Junior

:::interview[Why shouldn't you return JPA entities directly from an API?]{level=junior}
An entity maps the whole table, so it exposes every column, `password` and internal fields included. Bidirectional relationships send Jackson into infinite recursion, LAZY associations cause `LazyInitializationException` or proxy serialization errors, and every association Jackson touches fires another query (N+1). On top of that the API gets tied to the schema: rename a column and clients break. Returning DTOs decouples the API contract from the storage model.
:::

:::interview[What's wrong with naming a column `order` or a table `user`?]{level=junior}
`ORDER` is an SQL keyword in every DBMS, so statements with an unquoted `order` column fail with a syntax error. `USER` is reserved in PostgreSQL and H2, so a `user` table works on MySQL but breaks when you test with H2 or switch databases. Renaming (`sort_order`, `users`) is the cleanest fix; quoting works, but then every hand-written SQL statement must quote too.
:::

### Mid

:::interview[Jackson reports infinite recursion when serializing an entity. Why, and how do you fix it?]{level=mid}
A bidirectional relationship (`User.fullName` and `FullName.user`) makes Jackson go round in circles; newer Jackson stops at depth 1000 with a "nesting depth" error, older versions report `Infinite recursion (StackOverflowError)`. Quick fixes: `@JsonIgnore` or `@JsonBackReference` on the reverse side, or `@JsonIdentityInfo`. The proper fix: map to DTOs in the service, so entities need no Jackson annotations and there's no cycle.
:::

:::interview[How do you map a many-to-many join table that has extra columns (rating, status)?]{level=mid}
`@ManyToMany` can't do it, because it only manages the two FK columns. Turn the join table into its own entity with two `@ManyToOne`s. The primary key can be an `@EmbeddedId` made of the two FKs, with `@MapsId` so the columns are both PK and FK; or an auto-increment id plus a unique constraint on the FK pair. Either way, the FK pair must be unique.
:::

:::interview[What is the `No serializer found for class ...ByteBuddyInterceptor` error when returning an entity?]{level=mid}
An unloaded LAZY association is a Hibernate proxy; Jackson tries to serialize the proxy's internal `hibernateLazyInitializer` field and fails. If the transaction has already closed, it becomes `LazyInitializationException`. Don't paper over it with `@JsonIgnoreProperties` or EAGER; fetch exactly what you need in the service (fetch join, `@EntityGraph`) and map to a DTO.
:::

### Senior

:::interview[What's unusual about saving an `@EmbeddedId` entity with `repository.save()`?]{level=senior}
Spring Data decides between persist and merge from the id: a non-null id means "already exists". A composite key is always assigned before saving, so `save()` goes down the `merge` path and fires a SELECT before every INSERT. Fix it with `entityManager.persist`, by implementing `Persistable<ID>` with your own `isNew()`, or by adding a `@Version` field (a null version means a new entity).
:::

:::interview[How would you constrain lesson progress so it can only be recorded for an enrolled course and a lesson that belongs to it?]{level=senior}
A composite FK `(user_id, course_id)` from `user_course_lesson` to `user_course` guarantees the enrolment. That the lesson belongs to the course can't be guaranteed by a plain `lesson_id` FK, because lesson reaches course through chapter. Either check it in the service with one `exists` query on `lesson.chapter.course.id`, or denormalize `course_id` into `lesson`, add `UNIQUE(id, course_id)` and a composite FK `(lesson_id, course_id)`. The database option is airtight, but `lesson.course_id` must be kept in sync with the chapter.
:::

## Useful phrases for interviews

- "The enrolment table has its own columns, so I mapped it as an entity with an embedded id instead of a many-to-many."
- "With @MapsId, the two foreign keys double as the composite primary key."
- "`order` is a reserved word, so I renamed the column to `sort_order` before it reached production."
- "The recursion only showed up during serialization, after the transaction had already committed."
- "@JsonIgnore breaks the cycle, but it still leaks every other column, including the password hash."
- "Controllers only ever see DTOs; the mapping happens in the service while the transaction is still open."
- "The composite foreign key guarantees the enrolment exists, but not that the lesson belongs to that course, so the service checks that too."
- "I'd rather have one account table with roles than three nearly identical user tables."

## Summary

- The E-Learning schema: a one-to-many chain Teacher → Course → Chapter → Lesson, a one-to-one User–FullName (FK on `full_name`), a plain many-to-many User–Address (`@ManyToMany`), a many-to-many with attributes User–Course (the `UserCourse` entity with `@EmbeddedId`), and `UserCourseLesson` progress with a composite FK.
- Fixes to the slides: `Tearcher`, `Lession`, `SLICE`; avoid the names `order` and `user`; store enums as strings.
- Returning entities as JSON causes infinite recursion, leaked fields and proxy errors. `@JsonIgnore` only breaks the cycle; DTOs mapped in the service are the proper fix.

Next up: [ORM and JPA part 4: the persistence context, dirty checking and N+1](/en/posts/jpa-persistence-context-va-n-plus-1).

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
