---
title: "ORM and JPA (part 1): entities, relationships, the persistence context and N+1"
description: "Why ORM exists, what JPA and Hibernate are, how to define entities and repositories, one-to-one, one-to-many and many-to-many mappings, entity lifecycle, dirty checking and the N+1 problem."
date: 2026-11-17
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [jpa, hibernate, persistence-context, dirty-checking, lazy-loading, n-plus-1]
---

Most Java backends read and write their database through JPA/Hibernate. Typing `repository.save(entity)` is easy; understanding what Hibernate *actually* does behind it is what separates a junior from a senior. Why does changing a field produce an UPDATE even though you never called `save`? Why does an endpoint listing 50 courses fire 51 SQL statements? Where does `LazyInitializationException` come from?

This is part 1 of the ORM topic: the problem ORM solves, JPA and Hibernate, entities and repositories, relationships between entities, and then a deep dive into the persistence context, entity lifecycle, dirty checking, lazy vs eager loading and N+1. Part 2 ([ORM and JPA part 2](/en/posts/orm-va-jpa-phan-2)) covers JPQL, native queries, `@Transactional`, locking and open-session-in-view.

## 1. The problem: why we need a database

Imagine a hotel (or course) management app that keeps everything in `ArrayList`s: rooms, staff, guests. It works, but:

- **Data is lost** when the app crashes or restarts, because RAM is volatile.
- **Capacity is limited**: RAM is far smaller and pricier than disk.
- **It doesn't scale**: the data lives inside one process on one machine. Run two instances behind a load balancer and each has its own, diverging copy.
- Just as important, you get no **safe concurrent access** (transactions, locks) and no **flexible querying** (filters, joins, aggregates).

The fix is a database. The basic architecture:

```mermaid
flowchart LR
  A[Spring Boot app] --> R[Repository / JPA]
  R --> H[Hibernate]
  H --> J[JDBC API]
  J --> D[Database driver<br/>mysql-connector-j]
  D -->|MySQL wire protocol| DB[(MySQL)]
```

## 2. Terminology

### 2.1. Database driver and JDBC

Talking to a database needs something that handles the database's own wire **protocol**, **security** (authentication, TLS), **error handling** (error codes, dropped connections) and **performance** (prepared statements, compression, batching). That something is the **database driver**.

In Java, **JDBC** is the standard set of interfaces (`Connection`, `PreparedStatement`, `ResultSet`), and each database ships a driver that implements it (`mysql-connector-j`, `postgresql`). Code above JDBC stays database-agnostic.

One more piece the slides skip but production always has: a **connection pool** (Spring Boot uses **HikariCP** by default). Opening a TCP connection and authenticating costs milliseconds to tens of milliseconds, so the pool keeps connections ready for reuse. Pool size is an important knob: too small and requests queue up, too large and the database drowns in concurrent connections.

Plain JDBC looks like this, which is exactly why ORMs exist:

```java
String sql = "SELECT id, title, price FROM courses WHERE teacher_id = ?";
try (Connection conn = dataSource.getConnection();
     PreparedStatement ps = conn.prepareStatement(sql)) {
    ps.setLong(1, teacherId);
    try (ResultSet rs = ps.executeQuery()) {
        List<Course> result = new ArrayList<>();
        while (rs.next()) {
            result.add(new Course(rs.getLong("id"), rs.getString("title"), rs.getBigDecimal("price")));
        }
        return result;
    }
}
```

### 2.2. ORM

A relational database organises data into **tables, rows and foreign keys**. Java organises it into **classes, objects and references**. The two models don't line up (the *object-relational impedance mismatch*):

| Java | Relational |
| --- | --- |
| Objects have identity (`==`) and equality (`equals`) | Rows are identified by a primary key |
| A reference `course.getTeacher()` | A foreign key `teacher_id` + a JOIN |
| A collection `teacher.getCourses()` | Doesn't exist; you query back through the FK |
| Inheritance | No such concept |
| Free navigation of an object graph | Every "hop" is a query |

**ORM (Object-Relational Mapping)** automatically converts between Java objects and table rows, in both directions.

### 2.3. JPA and Hibernate

Without an ORM, every query means writing SQL by hand, mapping the `ResultSet` to objects by hand and managing connections by hand, hundreds of times over.

- **JPA** (Java Persistence API, now **Jakarta Persistence**) is a **specification**: a set of interfaces and annotations (`EntityManager`, `@Entity`, `@OneToMany`...) describing how objects map to tables and how to work with them. JPA alone doesn't run anything.
- **Hibernate** is the most popular JPA **implementation** and the Spring Boot default. Others include EclipseLink and OpenJPA.
- **Spring Data JPA** sits on top of JPA: it generates repositories from interfaces, derives queries from method names and handles pagination.

```mermaid
flowchart TB
  SD[Spring Data JPA<br/>JpaRepository, derived queries] --> JPA[JPA spec<br/>EntityManager, annotations]
  JPA --> HB[Hibernate<br/>implementation]
  HB --> JDBC[JDBC + driver]
```

A version note: since Spring Boot 3 the package is `jakarta.persistence.*`, not `javax.persistence.*`. Old tutorials and code using `javax` won't compile on Boot 3+.

What JPA/Hibernate gives you:

- **ORM**: entity-to-table mapping.
- **JPQL**: a query language over entities that Hibernate translates to your database's SQL (more in part 2).
- **Schema generation** from entities (`spring.jpa.hibernate.ddl-auto`). Handy while learning, but **never use `update` or `create` in production**: it doesn't drop columns, doesn't migrate data and can't be reviewed. In production use **Flyway** or **Liquibase** with `ddl-auto=validate`.
- **Performance features**: the first-level cache (the persistence context), second-level cache, lazy loading, batching, dirty checking.
- **Spring integration**: declarative transactions, repositories, exception translation.

## 3. Getting started

### 3.1. Setup

Two dependencies: the Spring Data JPA starter and the MySQL driver.

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-data-jpa</artifactId>
</dependency>
<dependency>
    <groupId>com.mysql</groupId>
    <artifactId>mysql-connector-j</artifactId>
    <scope>runtime</scope>
</dependency>
```

Configure the datasource (URL, username, password) in `application.yml`:

```yaml
spring:
  datasource:
    url: jdbc:mysql://localhost:3306/elearning
    username: app
    password: ${DB_PASSWORD}        # from an environment variable; never commit passwords
    hikari:
      maximum-pool-size: 10
  jpa:
    hibernate:
      ddl-auto: validate            # update is fine in dev; validate + Flyway in prod
    open-in-view: false             # see part 2
    properties:
      hibernate:
        jdbc.batch_size: 50
        default_batch_fetch_size: 50
logging:
  level:
    org.hibernate.SQL: debug        # print SQL during development
```

You usually don't need `driver-class-name`; Spring Boot infers it from the URL.

### 3.2. Defining an entity

```java
import jakarta.persistence.*;

@Entity
@Table(name = "courses")
public class Course {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(precision = 12, scale = 2)
    private BigDecimal price;

    @Enumerated(EnumType.STRING)
    private CourseStatus status;

    @Transient
    private int viewCountInMemory; // not persisted

    protected Course() {} // required by JPA

    public Course(String title, BigDecimal price) {
        this.title = title;
        this.price = price;
        this.status = CourseStatus.DRAFT;
    }
    // getters, domain methods...
}
```

The annotations from the slides, plus the details that matter:

- `@Entity`: marks the class as a JPA-managed entity.
- `@Id`: the primary key. Every entity **must** have one.
- **A no-arg constructor**: Hibernate instantiates objects via reflection when reading from the database. It doesn't need to be `public`; `protected` is enough and better, because other code can't create half-empty objects.

:::tradeoff[JPA id generation: `IDENTITY` vs `SEQUENCE` vs `UUID`]{level=mid}
`@GeneratedValue`: the slides describe it as "marks an auto-increment field", but it really **chooses an id generation strategy**:

- `IDENTITY`: the database's auto-increment. Common with MySQL. Downside: Hibernate must run the INSERT immediately to learn the id, which **disables JDBC batch inserts**.
- `SEQUENCE`: a database sequence (PostgreSQL, Oracle). Hibernate pre-allocates a block of ids (pooled optimizer, `allocationSize=50`), so inserts can be batched. The best choice when the database supports it. MySQL has no sequences, and Hibernate emulates them with a table, which is slow.
- `UUID`: ids generated in the application. Random UUID v4 fragments InnoDB's B-tree index; if you want UUIDs, use a time-ordered one (UUID v7).
:::

- `@Table`: the table name. Without it Hibernate derives one from the class name (Spring Boot turns `CourseCategory` into `course_category`).
- `@Transient`: a field that isn't persisted.

:::pitfall[`EnumType.ORDINAL` corrupts old data when you insert an enum constant]{level=junior}
`@Enumerated(EnumType.STRING)`: use it instead of the default `ORDINAL`; with `ORDINAL`, JPA stores the constant's position, so inserting a new enum constant in the middle silently corrupts existing data.
:::

A few rules the slides don't mention but that cause real bugs:

- **Don't make the entity class or its methods `final`**: Hibernate creates proxies (subclasses) for lazy loading.

:::pitfall[Lombok `@Data` on an entity causes hidden queries and `StackOverflowError`]{level=mid}
**Don't put Lombok's `@Data` on JPA entities**: the generated `toString`/`hashCode` walk lazy associations, triggering surprise queries, `LazyInitializationException` or a `StackOverflowError` on bidirectional relationships.
:::

:::pitfall[A `hashCode` based on a generated id makes entities "vanish" from a `HashSet`]{level=senior}
**`equals`/`hashCode`** on JPA entities: don't naively base them on a generated id (it's `null` before persist, so the hashCode changes after saving and the object "vanishes" from a `HashSet`). Safe options: an immutable natural key if you have one, or compare by id while returning a class-constant `hashCode`.
:::

### 3.3. Defining a repository

```java
public interface CourseRepository extends JpaRepository<Course, Long> {

    List<Course> findByStatus(CourseStatus status);

    Optional<Course> findByTitleIgnoreCase(String title);

    Page<Course> findByTeacherId(Long teacherId, Pageable pageable);

    boolean existsByTitle(String title);
}
```

- The interface extends `JpaRepository<Entity, IdType>`; Spring Data generates the implementation at startup (a proxy backed by `SimpleJpaRepository`).
- `JpaRepository` gives you `save`, `findById`, `findAll`, `deleteById`, paging and sorting out of the box.
- Methods named by convention (**derived queries**) such as `findByStatus` are parsed by Spring Data into JPQL.
- The slides say to annotate it with `@Repository`. For an interface extending `JpaRepository` that's **unnecessary**: Spring Data detects it and exception translation is already in place. `@Repository` is for hand-written DAO classes.

### 3.4. Defining a service

```java
@Service
public class CourseService {

    private final CourseRepository courseRepository;

    public CourseService(CourseRepository courseRepository) { // constructor injection
        this.courseRepository = courseRepository;
    }

    @Transactional
    public CourseResponse create(CreateCourseRequest req) {
        if (courseRepository.existsByTitle(req.title())) {
            throw new DuplicateCourseException(req.title());
        }
        Course saved = courseRepository.save(new Course(req.title(), req.price()));
        return CourseResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public CourseResponse get(long id) {
        return courseRepository.findById(id)
                .map(CourseResponse::from)
                .orElseThrow(() -> new CourseNotFoundException(id));
    }
}
```

The slides use `@Autowired` on a field. The recommended style is **constructor injection** as above: fields can be `final`, there's no "not yet injected" state, unit tests don't need Spring, and a class with too many dependencies shows it right in the constructor. With a single constructor you don't even need `@Autowired`. More in [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection).

### 3.5. How the layers fit together

Client → Controller → Service → Repository → DB. Controllers take and return DTOs, services hold business logic and transaction boundaries, repositories work with entities, entities map to tables. The layers are covered in more detail in [Web and REST APIs](/en/posts/web-va-rest-api).

## 4. Relationships between entities

### 4.1. Entities, attributes, relationships

- **Entity**: something the system needs to store, e.g. Teacher, Course, Student.
- **Attribute**: a property of an entity: id, name, age...
- **Relationship**: how entities relate. Three kinds:
  - **One-to-one (1-1)**: each student may borrow exactly one book, and each book goes to one student.
  - **One-to-many (1-n)**: each student may borrow many books.
  - **Many-to-many (n-n)**: a student attends many classes, a class has many students.

### 4.2. How a relational database represents them

A relational database is a set of tables, one per entity, linked by keys:

- **Primary key**: a column (or set of columns) that uniquely identifies each row.
- **Foreign key**: a column pointing at another table's primary key; it's the "common ground" that joins two tables. The database enforces it: you can't point at a row that doesn't exist.

Where the foreign key goes:

- **1-1**: in theory either table works, but **put it on the dependent table** (the one that can't exist on its own) and add a **UNIQUE** constraint on it; otherwise the database happily allows two rows to point at the same parent and you've built a 1-n by accident.
- **1-n**: the FK **must** go on the "many" side (each book stores `student_id`). Putting it on the "one" side would need several values in one cell, breaking first normal form.
- **n-n**: you need a **join table** with two FK columns pointing at both tables; the pair usually forms the join table's primary key.

A trimmed-down design for the e-learning pet project:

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

### 4.3. Owning side and mappedBy (the slides get this backwards)

Before going through each kind, here's the single most important concept for bidirectional relationships in JPA:

- **Owning side**: the entity that **holds the foreign key**, marked with `@JoinColumn` (or `@JoinTable` for many-to-many). Hibernate **only looks at this side** when deciding what to write to the FK column.
- **Inverse side**: the entity that declares `mappedBy = "fieldOnTheOtherSide"`. It exists purely for navigation in Java; **changes made only here are not written to the database**.

:::pitfall[Changes made only on the `mappedBy` side are not written to the database]{level=mid}
In a bidirectional JPA relationship, the side holding the foreign key (`@JoinColumn`) is the *owning* side, the side declaring `mappedBy` is the *inverse* side, and Hibernate only looks at the owning side when writing the FK column. The slides describe `mappedBy` as "marks the entity that owns the relationship (the one without the foreign key)". The part about the FK location is right (the `mappedBy` side holds no FK), but **the terminology is reversed**: per the JPA spec the `mappedBy` side is the *inverse* side and the FK holder is the *owning* side. Getting this wrong leads to a classic bug: calling `teacher.getCourses().add(course)` without `course.setTeacher(teacher)` leaves `teacher_id` as `null`.
:::

The value of `mappedBy` is the **Java field name** on the other entity, not a column name.

### 4.4. One-to-one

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
- The slides use `fetch = FetchType.EAGER`: loading a user loads the profile too. EAGER is indeed the default for `@OneToOne` and `@ManyToOne`, but the recommendation is to **always set LAZY** and fetch deliberately when needed (see section 6).

Senior tip: `@MapsId` makes `UserProfile` share the primary key of `User` (`user_profiles.user_id` is both PK and FK). No separate id column, no extra index, and looking up a profile is just `findById(userId)`.

:::pitfall[The inverse side of a `@OneToOne` can't be lazy]{level=senior}
In a bidirectional `@OneToOne` (say `User` has a `profile` field with `mappedBy`, and `UserProfile` holds the FK), **the inverse side of a @OneToOne can't be lazy** in Hibernate without bytecode enhancement: Hibernate has to query to find out whether it's `null` or not, so loading a `User` always triggers a query for its `UserProfile`. If you don't really need to navigate from `User`, drop the `profile` field altogether.
:::

### 4.5. One-to-many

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

### 4.6. Many-to-many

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

### 4.7. Cheat sheet

| Annotation | Owning side has | Inverse side has | Default fetch |
| --- | --- | --- | --- |
| `@OneToOne` | `@JoinColumn` (or `@MapsId`) | `mappedBy` | EAGER |
| `@ManyToOne` / `@OneToMany` | `@ManyToOne` + `@JoinColumn` | `@OneToMany(mappedBy)` | EAGER / LAZY |
| `@ManyToMany` | `@JoinTable(joinColumns, inverseJoinColumns)` | `mappedBy` | LAZY |

## 5. The persistence context and entity lifecycle

The slides don't cover this, but it comes up in almost every senior interview.

### 5.1. What the persistence context is

The **persistence context** is a memory area tied to an `EntityManager` (a `Session` in Hibernate terms) that holds the entities currently being managed, essentially a map from `(entity type, id)` to object. In Spring, by default one persistence context lives as long as **one transaction**.

It guarantees two things:

- **First-level cache**: calling `findById(1)` twice in the same transaction runs one SQL statement; the second call is served from the context.
- **Identity**: within one context, a database row corresponds to exactly **one** Java object, so `em.find(Course.class, 1) == em.find(Course.class, 1)` is `true`.

### 5.2. The four entity states

```mermaid
stateDiagram-v2
  [*] --> Transient: new Course()
  Transient --> Managed: persist()
  Managed --> Removed: remove()
  Removed --> Managed: persist()
  Managed --> Detached: transaction ends / clear() / detach()
  Detached --> Managed: merge() (returns a new managed copy)
  Removed --> [*]: flush + commit (DELETE)
  [*] --> Managed: find() / query
```

| State | Has an id? | Tracked by the context? | Notes |
| --- | --- | --- | --- |
| **Transient (new)** | Usually not | No | A plain Java object, unrelated to the database |
| **Managed (persistent)** | Yes | Yes | Every change is written automatically on flush |
| **Detached** | Yes | No | The context is closed; changing it does nothing |
| **Removed** | Yes | Yes, scheduled for deletion | The DELETE runs on flush |

`persist` vs `merge`:

- `persist(entity)`: makes *that very object* managed.
- `merge(entity)`: **copies** the state of the (usually detached) object onto a managed instance (loading it from the database if needed) and **returns that managed instance**. The argument stays detached. A common bug is to keep modifying the original object after merging.

:::pitfall[`save()` with an assigned id always runs `merge` and an extra SELECT]{level=senior}
Spring Data's `save()` calls `persist` if the entity is "new" (null id, or null `@Version`), otherwise `merge`. Consequence: if you **assign ids yourself** (say, UUIDs generated in the app), `save` always goes down the `merge` path and fires an extra SELECT before every INSERT. Fix it by implementing `Persistable<ID>` or adding a `@Version` field.
:::

### 5.3. Dirty checking and flushing

When an entity is loaded into the context, Hibernate keeps a **snapshot** of its initial state. On **flush**, it compares each field with the snapshot and issues an UPDATE for anything that changed. That's **dirty checking**.

```java
@Transactional
public void rename(long courseId, String newTitle) {
    Course course = courseRepository.findById(courseId).orElseThrow();
    course.rename(newTitle);
    // No save() needed: course is managed, so on commit Hibernate flushes
    // and issues UPDATE courses SET title=? ... on its own
}
```

With the default `FlushMode.AUTO`, a flush happens:

1. Before the transaction commits.
2. Before running a query that could be affected by pending changes (so the query sees them).
3. When you call `flush()` or `saveAndFlush()` explicitly.

Note that **flush is not commit**. A flush sends SQL to the database inside the current transaction; only the commit makes it durable and visible to others. A rollback after a flush still undoes everything.

Consequences worth remembering:

- Calling `save()` on a managed entity is redundant (harmless, but misleading).
- Accidentally changing a field on a managed entity (say, to "format" it for the response) is a **real database change**. One more reason to map to DTOs early.

:::til[Hibernate updates every column by default; `@DynamicUpdate` writes only changed ones]{level=mid}
When dirty checking finds a changed entity, Hibernate by default updates **all columns**, not just the changed ones, so it can reuse a prepared statement. `@DynamicUpdate` writes only the changed columns, which helps on wide tables.
:::

- Loading 10,000 entities in one transaction means 10,000 snapshots on the heap and a flush that compares 10,000 objects. For big jobs, work in chunks with `flush()` + `clear()` after each chunk, or use `@Transactional(readOnly = true)` when only reading (Hibernate then skips snapshots and dirty checking).

## 6. Lazy, eager and the N+1 problem

### 6.1. Lazy vs eager

- **EAGER**: loading the entity loads the association too (via a JOIN or an extra query).
- **LAZY**: the association is replaced by a **proxy** (for `@ManyToOne`) or a **wrapper collection** (`PersistentBag`, `PersistentSet` for `@OneToMany`). Hibernate runs the query only when you actually access the data.

:::tradeoff[LAZY vs EAGER for entity associations]{level=mid}
Why LAZY everywhere (including `@ManyToOne`/`@OneToOne`, which default to EAGER): EAGER is a **static** decision applied to **every** use case. Screens that need the teacher pay for it, and screens that don't pay for it anyway. And with JPQL, EAGER associations aren't joined; they're loaded with a separate query per row, which is N+1 in disguise. LAZY plus deliberate, per-use-case fetching keeps you in control.
:::

**`LazyInitializationException`** is thrown when you touch a lazy association after the persistence context has closed (the entity is detached), typically when an entity is returned to the controller and Jackson serializes `course.getTeacher().getName()`. The right fix is to fetch what you need inside the service (fetch join, entity graph, DTO projection), **not** to switch to EAGER or enable `open-in-view` (see part 2).

### 6.2. What N+1 is

```java
@Transactional(readOnly = true)
public List<CourseSummary> listCourses() {
    return courseRepository.findAll().stream()                 // 1 query: SELECT * FROM courses
            .map(c -> new CourseSummary(c.getTitle(),
                                        c.getTeacher().getName())) // N queries: SELECT * FROM teacher WHERE id=?
            .toList();
}
```

One query loads N courses, then each course triggers another query for its teacher: **N+1** queries in total. For 50 rows that's 51 database round trips. It's fast on localhost so nobody notices; in production, with network latency and concurrent traffic, it falls over.

How to catch it: log SQL in development; turn on `hibernate.generate_statistics=true`; write tests that assert the number of statements (libraries such as *datasource-proxy* or *Hypersistence Utils* make that easy).

### 6.3. How to fix it

**1. Fetch join in JPQL**: load the association in the same SQL statement with a JOIN.

```java
@Query("select c from Course c join fetch c.teacher where c.status = :status")
List<Course> findWithTeacherByStatus(@Param("status") CourseStatus status);
```

**2. `@EntityGraph`**: declare which associations to fetch without writing JPQL; works with derived queries.

```java
@EntityGraph(attributePaths = {"teacher", "tags"})
List<Course> findByStatus(CourseStatus status);
```

**3. Batch fetching**: still lazy, but when initialisation happens Hibernate groups many ids into one `WHERE id IN (...)`. N+1 becomes 1 + ceil(N/batch).

```yaml
spring.jpa.properties.hibernate.default_batch_fetch_size: 50
```

Or put `@BatchSize(size = 50)` on specific collections/entities. This is a safety net worth enabling by default.

**4. DTO projection**: select only the columns you need, without loading entities or dirty checking. The fastest option for read-only screens.

```java
public record CourseSummary(Long id, String title, String teacherName) {}

@Query("""
       select new com.vinhnq.elearning.dto.CourseSummary(c.id, c.title, t.name)
       from Course c join c.teacher t
       where c.status = :status
       """)
List<CourseSummary> findSummaries(@Param("status") CourseStatus status);
```

:::tradeoff[Fixing N+1: fetch join vs `@EntityGraph` vs batch size vs DTO projection]{level=mid}
| Approach | Queries | Pros | Cons |
| --- | --- | --- | --- |
| Fetch join | 1 | Precise control | Collection fetch + paging pages in memory; can't fetch two `List`s at once |
| `@EntityGraph` | 1 | No JPQL needed | Same limits as fetch join |
| Batch size | 1 + N/size | Configure once, safe with paging | Still more than one query |
| DTO projection | 1 | Lightest, exactly the columns needed | Can't modify entities, you write the query |
:::

Fetch-join traps with collections:


:::pitfall[A collection `join fetch` with `Pageable` pages in memory]{level=senior}
**Collection fetch join + `Pageable`**: Hibernate can't apply `LIMIT` (each teacher is multiplied into several rows), so it loads everything and pages in memory, logging warning `HHH90003004`. On a large table that's an OOM. Instead, query a page of ids first, then fetch-join by those ids; or rely on batch fetching.
:::

- **`MultipleBagFetchException`**: fetch-joining two `List` collections in one query. Switching to `Set` silences the error but produces a **Cartesian product** (10 tags × 100 enrolments = 1,000 rows for one course). Fetch each collection in its own query.

:::til[Hibernate 6 de-duplicates fetch-join results]{level=mid}
In Hibernate 6, collection `join fetch` results are de-duplicated automatically; you no longer need `DISTINCT` as in Hibernate 5.
:::

## Exercises

All exercises across the three ORM lessons build on the **e-learning** pet project (another edition of the course uses a **hotel management** brief with Hotel, Room and Employee; the approach is identical). The full brief is in [Hands-on pet project](/en/posts/pet-project-thuc-hanh).

### Exercise 1: Create an entity for every table

**Task (paraphrased):** for each table in the pet project's database design, create a matching entity.

Solution: following the ERD in section 4.2, create `User`, `UserProfile`, `Teacher`, `Student`, `Course`, `Tag` and `Enrollment`. Each one has `@Id` + `@GeneratedValue`, a `protected` no-arg constructor, enums stored with `EnumType.STRING` and money as `BigDecimal`. For example, `Student`:

```java
@Entity
@Table(name = "students")
public class Student {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String email;

    private String name;

    @OneToMany(mappedBy = "student")
    private Set<Enrollment> enrollments = new HashSet<>();

    protected Student() {}

    public Student(String email, String name) {
        this.email = email;
        this.name = name;
    }
}
```

Verification: set `ddl-auto=validate` and let Flyway create the tables; if an entity drifts from the schema, the app refuses to start, so you find out during development rather than at runtime.

### Exercise 2: A repository per entity

**Task (paraphrased):** create a repository interface for each entity.

```java
public interface TeacherRepository extends JpaRepository<Teacher, Long> {}
public interface StudentRepository extends JpaRepository<Student, Long> {
    Optional<Student> findByEmail(String email);
}
public interface EnrollmentRepository extends JpaRepository<Enrollment, Long> {
    boolean existsByStudentIdAndCourseId(Long studentId, Long courseId);
    long countByCourseId(Long courseId);
}
```

In practice, not every entity needs its own repository: a child that only lives inside an aggregate (like `UserProfile`, cascaded from `User`) can be handled through its parent. That's DDD's *aggregate root* idea.

### Exercise 3: Replace the echo endpoints with real data (CRUD)

**Task (paraphrased):** the endpoints defined in the REST lesson (which currently echo their input) must now read and write the real database. The other edition of the course asks for the same thing: full CRUD for each main entity (hotels, rooms, staff...).

```java
@Service
public class CourseService {
    private final CourseRepository courseRepository;
    private final TeacherRepository teacherRepository;

    public CourseService(CourseRepository courseRepository, TeacherRepository teacherRepository) {
        this.courseRepository = courseRepository;
        this.teacherRepository = teacherRepository;
    }

    @Transactional
    public CourseResponse create(CourseRequest req) {
        // getReferenceById returns a proxy without a SELECT; we only need the id for the FK.
        // If the teacher doesn't exist, the FK constraint fails on INSERT.
        Teacher teacher = teacherRepository.getReferenceById(req.teacherId());
        Course course = new Course(req.title(), req.price());
        teacher.addCourse(course);
        return CourseResponse.from(courseRepository.save(course));
    }

    @Transactional(readOnly = true)
    public Page<CourseResponse> search(Pageable pageable) {
        return courseRepository.findAll(pageable).map(CourseResponse::from);
    }

    @Transactional
    public CourseResponse update(long id, CourseRequest req) {
        Course course = courseRepository.findById(id)
                .orElseThrow(() -> new CourseNotFoundException(id));
        course.update(req.title(), req.price()); // dirty checking issues the UPDATE
        return CourseResponse.from(course);
    }

    @Transactional
    public void delete(long id) {
        if (!courseRepository.existsById(id)) throw new CourseNotFoundException(id);
        courseRepository.deleteById(id);
    }
}
```

Points worth noticing: `update` doesn't call `save` (dirty checking), `create` uses `getReferenceById` to skip a SELECT, `search` is paginated from day one, and a missing course throws an exception that a `@RestControllerAdvice` turns into a 404. If `CourseResponse.from` reads `course.getTeacher().getName()` inside `search`, you get N+1, so enable `default_batch_fetch_size` or use a projection.

### Exercise 4: Map the relationships between entities

**Task (paraphrased):** add the relationship annotations (1-1, 1-n, n-n) to the entities so they match the database's foreign keys, and keep building out the data logic behind the APIs.

Solution: apply the mappings from sections 4.4 to 4.6:

- `User` 1-1 `UserProfile` with `@MapsId`, with `cascade` + `orphanRemoval` only on the `User` side.
- `Teacher` 1-n `Course`: `@ManyToOne(fetch = LAZY)` on `Course` as the owning side, plus `addCourse`/`removeCourse` helpers.
- `Course` n-n `Tag` through `@JoinTable course_tags`, as a `Set`, with no REMOVE cascade.
- `Student` - `Course` through the `Enrollment` entity (because of `enrolled_at`), with a unique constraint on `(student_id, course_id)`.

The enrolment API built on top:

```java
@Transactional
public EnrollmentResponse enroll(long courseId, long studentId) {
    if (enrollmentRepository.existsByStudentIdAndCourseId(studentId, courseId)) {
        throw new AlreadyEnrolledException(studentId, courseId);  // → 409
    }
    Enrollment e = new Enrollment(
            studentRepository.getReferenceById(studentId),
            courseRepository.getReferenceById(courseId),
            Instant.now());
    return EnrollmentResponse.from(enrollmentRepository.save(e));
}
```

Checking `exists` before inserting still races when two requests arrive together; the unique constraint in the database is the last line of defence, so catch `DataIntegrityViolationException` and map it to 409.

### Further reading from the slides

The slides suggest reading up on entity relationships (covered in section 4), Spring **filters** (servlet filters that run before the DispatcherServlet, used for logging, trace ids and authentication) and **Dependency Injection** (see [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection)).

## Interview questions

### Junior

:::interview[What's the difference between JPA and Hibernate?]{level=junior}
JPA (Jakarta Persistence) is a specification: interfaces and annotations that define how objects map to tables. Hibernate is an implementation of it (with extra features of its own). Code written against the JPA API can switch to another implementation such as EclipseLink. Spring Data JPA sits on top and generates repositories.
:::

:::interview[Why does an entity need a no-arg constructor?]{level=junior}
When reading from the database, Hibernate creates the object via reflection and then sets its fields, so it needs a no-arg constructor. It can be `protected` so outside code can't create empty objects. Hibernate also creates proxies (subclasses) for lazy loading, so the class must not be `final`.
:::

:::interview[In a one-to-many relationship, where does the foreign key go and why?]{level=junior}
On the "many" table (each course stores `teacher_id`). On the "one" side a single cell would have to hold many values, which breaks first normal form. In JPA the `@ManyToOne` side holds the FK and is the owning side.
:::

:::interview[What is mappedBy for?]{level=junior}
It marks the inverse side of a bidirectional relationship; its value is the field name on the other entity. The `mappedBy` side holds no FK and changes made only there aren't written to the database; Hibernate relies solely on the owning side (the one with `@JoinColumn`/`@JoinTable`).
:::

### Mid

:::interview[Name the entity states. How do persist and merge differ?]{level=mid}
Transient (new, not managed), managed (in the persistence context, changes are written automatically), detached (the context has closed), removed (scheduled for deletion). `persist` makes the object itself managed. `merge` copies the object's state onto a managed instance and returns that instance; the argument stays detached.
:::

:::interview[What is dirty checking? Why does changing an entity produce an UPDATE without calling save?]{level=mid}
When an entity is loaded, Hibernate keeps a snapshot. On flush (before commit or before a related query) it compares the entity to the snapshot and issues UPDATEs for changed entities. A managed entity inside a transaction doesn't need `save`. The flip side: modifying an entity just for display also gets persisted.
:::

:::interview[When does LazyInitializationException happen and how do you fix it?]{level=mid}
When you access a lazy association after the persistence context has closed, usually in the controller or while Jackson serializes an entity. Fix it by fetching everything you need inside the service's transaction (fetch join, `@EntityGraph`, DTO projection) and returning DTOs. Don't "fix" it with EAGER or open-in-view; that hides the problem and causes N+1.
:::

:::interview[How do CascadeType.REMOVE and orphanRemoval differ?]{level=mid}
`REMOVE` deletes children when the parent is deleted. `orphanRemoval` deletes a child when it's removed from the parent's collection (the link is broken), even if the parent lives on. Both only make sense for true ownership, and never on `@ManyToMany`.
:::

:::interview[Why use a Set instead of a List for @ManyToMany?]{level=mid}
A `List` without an order column is a bag: removing one element makes Hibernate delete all of that entity's rows in the join table and re-insert the rest. A `Set` lets it delete exactly one row. Fetch-joining two bags at once also throws `MultipleBagFetchException`.
:::

### Senior

:::interview[What is N+1, and how do you detect and fix it?]{level=senior}
One query loads N parent rows, then each row triggers a lazy query for an association: N+1 round trips. Detect it with SQL logging, Hibernate statistics or tests that assert the statement count. Fix it per use case: fetch join or `@EntityGraph` for to-one associations, batch fetching (`default_batch_fetch_size`) as a safety net, DTO projections for read-only screens. For collections with pagination, query a page of ids first and then fetch by id, to avoid in-memory paging.
:::

:::interview[Why does GenerationType.IDENTITY disable batch inserts? Which id strategy would you pick?]{level=senior}
With IDENTITY the id only exists after the INSERT runs, and Hibernate needs the id as soon as you persist so it can put the entity in the persistence context, so it has to insert one row at a time. SEQUENCE with a pooled optimizer pre-allocates ids, so inserts batch nicely; that's the best choice on PostgreSQL/Oracle. On MySQL you usually live with IDENTITY, or generate time-ordered ids in the application (UUID v7, Snowflake) to avoid index fragmentation, plus `Persistable` so `save` doesn't issue a needless SELECT.
:::

:::interview[Why is the inverse side of a @OneToOne loaded eagerly even when marked LAZY?]{level=senior}
To create a proxy, Hibernate must know whether the association is `null` or not. The owning side has an FK column, so it knows immediately; the inverse side has no column and must query the other table. Workarounds: use `@MapsId` and map only the child-to-parent direction, enable bytecode enhancement, or replace the association with an explicit query when needed.
:::

:::interview[A JPA batch job processing a million rows runs out of memory and gets slower over time. Why, and what do you do?]{level=senior}
The persistence context keeps every loaded entity plus its snapshot, so heap usage grows linearly and every flush dirty-checks everything. Fix: process in chunks (read with keyset pagination), `flush()` + `clear()` after each chunk, enable `hibernate.jdbc.batch_size` with `order_inserts/order_updates`, use SEQUENCE ids so inserts can batch, use `readOnly` or a `StatelessSession` when you don't need dirty checking, or use bulk UPDATEs / plain JDBC for mass operations.
:::

## Useful phrases for interviews

- "The owning side is the one with the foreign key; mappedBy just marks the inverse side for navigation."
- "I default every association to LAZY and decide what to fetch per use case."
- "That endpoint had a classic N+1: one query for the courses and one more per course for the teacher."
- "Because the entity is managed, dirty checking picks up the change on flush, so there's no need to call save."
- "We use a DTO projection for read-only screens; it skips the persistence context entirely."
- "I'd rather not cascade removals here, because deleting a teacher shouldn't wipe out course history."
- "With IDENTITY generation Hibernate can't batch inserts, which is why we moved to sequences on PostgreSQL."
- "Turning off open-in-view surfaced every place where we were lazily loading outside a transaction."

## Summary

- ORM bridges the object-relational mismatch; JPA is the spec, Hibernate the implementation, Spring Data JPA generates repositories.
- Entities need an `@Id` and a no-arg constructor; the id strategy directly affects batch inserts.
- Relationships: the FK goes on the many side; the FK holder is the owning side, the `mappedBy` side is the inverse side; keep both sides in sync with helper methods; be careful with cascades.
- The persistence context is the first-level cache and where dirty checking happens; know the four entity states and the persist/merge difference.
- LAZY by default, fetch deliberately per use case; spot and fix N+1 with fetch joins, entity graphs, batch size or projections.

Next up: [ORM and JPA part 2: JPQL, native queries, transactions and locking](/en/posts/orm-va-jpa-phan-2).

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
