---
title: "ORM and JPA: JDBC, Hibernate, entities and repositories"
description: "Why ORM exists, what JDBC, JPA, Hibernate and Spring Data JPA are, how to define entities, repositories and services, how to size the connection pool, manage the schema with Flyway and write equals/hashCode for entities."
date: 2026-11-17
area: database
level: junior
kind: concept
series: backend-fundamentals
tags: [jpa, hibernate, jdbc, spring-data-jpa, hikaricp, flyway]
---

> **ORM and JPA** series: **1. Entities and repositories** · [2. Entity relationships](/en/posts/jpa-quan-he-va-persistence-context) · [3. The E-Learning schema, DTOs, JSON](/en/posts/jpa-anh-xa-e-learning-va-json) · [4. Persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1) · [5. JPQL, @Transactional, locking](/en/posts/orm-va-jpa-phan-2)

Most Java backends read and write their database through JPA/Hibernate. Typing `repository.save(entity)` is easy; using it correctly in production means understanding the layers underneath: JDBC and the driver, the connection pool, the JPA specification, Hibernate, and how Spring Data turns an interface into a repository.

This is part 1 of the ORM and JPA series: the problem ORM solves, the terminology, setup, defining entities, repositories and services, and then the things that cause real incidents: connection pool sizing, managing the schema with Flyway instead of `ddl-auto`, and `equals`/`hashCode` on entities. You only need basic Java and SQL (see the [Databases](/en/posts/database) series). Relationships between entities, the persistence context and N+1 are in [part 2](/en/posts/jpa-quan-he-va-persistence-context); JPQL, `@Transactional` and locking are in [part 3](/en/posts/orm-va-jpa-phan-2).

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
- **JPQL**: a query language over entities that Hibernate translates to your database's SQL (more in [part 5 of the series](/en/posts/orm-va-jpa-phan-2)).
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
    open-in-view: false             # see part 5 of the series
    properties:
      hibernate:
        jdbc.batch_size: 50
        default_batch_fetch_size: 50
logging:
  level:
    org.hibernate.SQL: debug        # print SQL during development
```

You usually don't need `driver-class-name`; Spring Boot infers it from the URL.

:::til[Hibernate 6 detects the dialect itself; you don't need `hibernate.dialect`]{level=junior}
Since Hibernate 6 (Spring Boot 3), the dialect is inferred from the JDBC connection's metadata. Classes such as `MySQL8Dialect` are deprecated and folded into `MySQLDialect`. Older tutorials still tell you to set `spring.jpa.database-platform=org.hibernate.dialect.MySQL8Dialect`; on Boot 3 that line only produces a deprecation warning at startup, so just delete it.
:::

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

:::pitfall[A derived `deleteBy...` query loads every entity and deletes them one by one]{level=mid}
Spring Data implements `deleteByStatus(...)` (or `removeBy...`) by **SELECTing the matching entities and calling `remove` on each one**, so that cascades and lifecycle callbacks still run. Deleting 10,000 rows means one SELECT plus 10,000 DELETE statements, and the method must run inside `@Transactional`. If you want a single `DELETE ... WHERE`, use `@Modifying @Query` (which in turn bypasses cascades and the persistence context; details in [part 3 of the ORM series](/en/posts/orm-va-jpa-phan-2)).
:::

:::tradeoff[`findById` vs `getReferenceById`]{level=mid}
- `findById(id)`: runs a SELECT right away (or serves it from the persistence context) and returns an `Optional`, so you know for sure the row exists. Use it when you need the data or want a clean 404.
- `getReferenceById(id)` (formerly `getOne`/`getById`, now deprecated): returns a **proxy** holding only the id, without a SELECT. Ideal when you just need to set a foreign key, e.g. `course.setTeacher(teacherRepository.getReferenceById(teacherId))`. The catch: if the id doesn't exist, you find out late, as an `EntityNotFoundException` when you touch a proxy field or an FK violation on INSERT.
- Rule of thumb: need the data or an early, clear error? `findById`. Only need a reference to write an FK? `getReferenceById`.
:::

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

### 3.5. The layers: Controller, DTO, Service, Repository, Entity

The last slide of the hands-on part splits the application into five components, each with one job:

| Component | Its job | Works with |
| --- | --- | --- |
| **Controller** | Receives HTTP requests, maps endpoints (`@GetMapping`...), validates input, calls the service, returns the response. No business logic. | DTOs |
| **DTO** (Data Transfer Object) | Carries data between client and server, and between controller and service. It holds only the fields the use case needs, so the entity's **sensitive or irrelevant fields stay hidden** (passwords, internal states). | Controller, Service |
| **Service** | Business logic and transaction boundaries; calls repositories and converts entities to DTOs and back. | DTOs above, entities below |
| **Repository** | Queries and changes data. | Entities |
| **Entity** | A class mapped to a table. | Repository, ORM |

The most important rule is that **DTOs and entities cross different boundaries**:

```mermaid
flowchart LR
  C[Client] <-->|JSON = DTO| CT[Controller]
  CT <-->|DTO| SV[Service]
  SV <-->|Entity| RP[Repository]
  RP <-->|"Entity ↔ SQL (Hibernate)"| DB[(Database)]
```

DTOs travel only between Client, Controller and Service; entities travel only between Service, Repository and the database, with the ORM sitting between Repository and DB. The service is the only place that sees both, so that's where entities are mapped to DTOs, **while the transaction is still open**:

```java
public record CourseResponse(Long id, String title, String teacherName) {
    static CourseResponse from(Course c) {
        return new CourseResponse(c.getId(), c.getTitle(), c.getTeacher().getName());
    }
}

@Transactional(readOnly = true)
public CourseResponse get(long id) {                       // in CourseService
    return courseRepository.findById(id)
            .map(CourseResponse::from)                      // touches LAZY associations while the session is open
            .orElseThrow(() -> new CourseNotFoundException(id));
}
```

:::tradeoff[Mapping entities to DTOs in the service or in the controller]{level=mid}
Map in the **service**: the controller never holds an entity, every LAZY association is read while the transaction is open so there's no `LazyInitializationException`, and you can switch `open-in-view` off. The cost is that the service returns API-shaped types (say `CourseResponse`), so when one service serves several kinds of client, teams add an internal DTO layer or a mapper (MapStruct). Map in the **controller**: the service looks "cleaner" and returns entities, but the controller reads LAZY associations after the transaction has closed, so you must pre-fetch everything it might touch or enable open-in-view (holding a connection for the whole request). My default: services take and return DTOs, and read-only screens query straight into DTO projections.
:::

Why not return entities directly (leaked `password`, JSON recursion on bidirectional relationships, LAZY proxy errors) is shown with real runs in [part 3 of the series](/en/posts/jpa-anh-xa-e-learning-va-json). The package layout and each layer's role in a complete Spring Boot project are in [Designing REST APIs with Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot) (section 4.1).

### 3.6. The connection pool: configuring HikariCP

Every SQL statement needs a connection. Spring borrows one from HikariCP when a transaction starts (or when a repository runs a query outside a transaction) and returns it when the transaction ends. So **a connection is held for the whole transaction**, not just while the SQL runs.

| Setting (`spring.datasource.hikari.*`) | Default | Meaning |
| --- | --- | --- |
| `maximum-pool-size` | 10 | Maximum number of connections, idle ones included |
| `minimum-idle` | same as `maximum-pool-size` | HikariCP recommends leaving it: a fixed-size pool |
| `connection-timeout` | 30000 ms | Wait longer than this for a connection and you get `SQLTransientConnectionException` |
| `max-lifetime` | 1800000 ms (30 min) | Retire and replace old connections; keep it a few minutes below any DB or proxy/firewall timeout |

Sizing: a bigger pool does **not** make the database faster. A database only truly runs about as many things in parallel as it has CPU cores (plus some slack for disk waits); beyond that, connections just fight over CPU, locks and memory. The HikariCP docs suggest a starting point of `connections = core_count * 2 + effective_spindle_count`, so an 8-core database on SSDs wants roughly 16-20 connections **for the whole system**. Divide that by the **number of application instances**: 10 pods with a pool of 20 each is 200 connections to one database, more than MySQL's default `max_connections` of 151. Before raising the pool size, look at `hikaricp.connections.pending` and `hikaricp.connections.acquire` (Micrometer via Actuator) to see whether requests are actually waiting for connections.

:::pitfall[Calling a remote API inside `@Transactional` holds a connection and drains the pool]{level=senior}
A `@Transactional` method that calls a payment service over HTTP for 2 seconds holds a database connection for those 2 seconds, even though it runs no SQL. With a pool of 10, ten concurrent requests are enough: the eleventh waits and then fails with `SQLTransientConnectionException: ... Connection is not available, request timed out after 30000ms`. Spring grabs the connection as soon as the `@Transactional` method is entered (to switch off autocommit), not at the first SQL statement. The fix: make remote calls **before or after** the transaction so it only wraps the database reads and writes, and always set timeouts on the HTTP client.
:::

### 3.7. Managing the schema: Flyway instead of `ddl-auto`

`spring.jpa.hibernate.ddl-auto` lets Hibernate generate DDL from your entities. The values are `none`, `validate`, `update`, `create` and `create-drop`. Spring Boot defaults to `create-drop` for embedded databases (H2) when there's no Flyway/Liquibase, and to `none` for real databases.

In production you use **versioned migrations**: every schema change is a numbered SQL file, committed with the code, reviewed like code, and applied exactly once per environment. Flyway records the history in a `flyway_schema_history` table along with a checksum of each file.

```text
src/main/resources/db/migration/
  V1__create_courses.sql
  V2__add_course_status.sql
```

```sql
-- V2__add_course_status.sql
ALTER TABLE courses ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'DRAFT';
CREATE INDEX idx_courses_status ON courses (status);
```

Add `org.flywaydb:flyway-core` (plus `flyway-mysql` for MySQL) and Spring Boot runs the migrations at startup, **before** Hibernate validates the schema.

:::tradeoff[`ddl-auto=update` vs Flyway vs Liquibase]{level=mid}
- `ddl-auto=update`: no SQL to write, but it never drops or renames columns (renaming a field just adds a new column and strands the data in the old one), doesn't migrate data, keeps no history, can't be reviewed, and lets environments drift apart. Only for prototypes.
- Flyway: plain SQL files, simple and readable. Rolling back means writing a new forward migration (undo migrations are a paid feature).
- Liquibase: XML/YAML/SQL changelogs with declarative rollback and SQL generation for many databases; more powerful, more complex.
- Most Spring projects pick Flyway plus `ddl-auto=validate`: migrations change the schema, Hibernate only checks that the entities match it.
:::

:::pitfall[Editing a migration that has already run stops the app from starting]{level=mid}
Flyway stores a checksum for every applied migration. Change the contents of `V1__create_courses.sql` after it has run somewhere, and the next startup fails with `Validate failed: Migrations have failed validation` (checksum mismatch). Applied migrations are immutable: to change something, add a new `V3__...` file. Only reach for `flyway repair` when you know exactly why (say, you edited a comment).
:::

### 3.8. `equals` and `hashCode` on entities

Entities often end up in `Set`s (`@ManyToMany`, `Set`-typed `@OneToMany`), so `equals`/`hashCode` must stay correct across every state: before persisting (null id), after persisting (with an id), and as a Hibernate proxy. A safe implementation when all you have is a generated id:

```java
@Entity
public class Course {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    // ...

    public Long getId() { return id; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Course other)) return false; // a proxy is a subclass, so instanceof still matches
        return id != null && id.equals(other.getId());  // go through the getter, never other.id
    }

    @Override
    public int hashCode() {
        return Course.class.hashCode(); // constant: same before and after persist, same for proxies
    }
}
```

- Two transient entities (null ids) are equal only if they're the same object.
- A constant `hashCode` means the object never ends up in the "wrong" bucket once its id is assigned. The cost is that every entity of the class lands in the same bucket, so a huge `HashSet` degrades to a linear scan; that's acceptable because in-memory entity collections are usually small. Use `Course.class.hashCode()` rather than `getClass().hashCode()`, because a proxy's class differs from the entity class.
- If the entity has an **immutable natural key** (ISBN, a business-assigned course code, an email that can't change), base both `equals` and `hashCode` on it instead; that's better still.

:::pitfall[Reading a Hibernate proxy's fields directly in `equals` always gives `null`]{level=senior}
For a lazy association, `course.getTeacher()` returns a **proxy** (a Hibernate-generated subclass) whose own fields are never populated; only method calls are forwarded to the real object. So in `equals`, writing `id.equals(other.id)` reads the proxy's `id` field, which is always `null`, and the comparison is wrong. Go through the getter `other.getId()` (Hibernate returns a proxy's id without a query), and check the type with `instanceof` instead of `getClass() != o.getClass()`, because the proxy's class isn't the entity class.
:::

## Exercises

All exercises across the three ORM lessons build on the **e-learning** pet project (another edition of the course uses a **hotel management** brief with Hotel, Room and Employee; the approach is identical). The full brief is in [Hands-on pet project](/en/posts/pet-project-thuc-hanh).

### Exercise 1: Create an entity for every table

**Task (paraphrased):** for each table in the pet project's database design, create a matching entity.

Solution: following the course's E-Learning schema (rebuilt in full in [part 3 of the series](/en/posts/jpa-anh-xa-e-learning-va-json)), create `User`, `FullName`, `Admin`, `Teacher`, `Course`, `Chapter`, `Lesson`, `UserCourse`, `UserCourseLesson` and `Address`. Each one has `@Id` + `@GeneratedValue` (except `UserCourse`, which uses an `@EmbeddedId` composite key), a `protected` no-arg constructor, status and lesson-type columns as enums stored with `EnumType.STRING`, and no column named `order`, since it clashes with an SQL keyword. Relationships aren't needed yet at this stage (that's Exercise 4); here is `Teacher`, a table with no foreign keys:

```java
@Entity
@Table(name = "teacher")
public class Teacher {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String username;

    @Column(nullable = false)
    private String password;            // a hash, never the raw password

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private Status status = Status.ACTIVE;

    @CreationTimestamp
    @Column(name = "created_date", updatable = false)
    private Instant createdDate;

    @UpdateTimestamp
    @Column(name = "updated_date")
    private Instant updatedDate;

    protected Teacher() {}

    public Teacher(String username, String passwordHash) {
        this.username = username;
        this.password = passwordHash;
    }
}
```

Verification: set `ddl-auto=validate` and let Flyway create the tables; if an entity drifts from the schema, the app refuses to start, so you find out during development rather than at runtime.

### Exercise 2: A repository per entity

**Task (paraphrased):** create a repository interface for each entity.

```java
public interface TeacherRepository extends JpaRepository<Teacher, Long> {}
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByUsername(String username);
    boolean existsByUsername(String username);
}
public interface UserCourseRepository extends JpaRepository<UserCourse, UserCourseId> {
    long countByCourseId(Long courseId);
}
```

In practice, not every entity needs its own repository: a child that only lives inside an aggregate (like `FullName`, cascaded from `User`) can be handled through its parent. That's DDD's *aggregate root* idea.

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
        Course course = new Course(req.name(), req.description());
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
        course.update(req.name(), req.description()); // dirty checking issues the UPDATE
        return CourseResponse.from(course);
    }

    @Transactional
    public void delete(long id) {
        if (!courseRepository.existsById(id)) throw new CourseNotFoundException(id);
        courseRepository.deleteById(id);
    }
}
```

Points worth noticing: `update` doesn't call `save` (dirty checking), `create` uses `getReferenceById` to skip a SELECT, `search` is paginated from day one, and a missing course throws an exception that a `@RestControllerAdvice` turns into a 404. If `CourseResponse.from` reads `course.getTeacher().getName()` inside `search`, you get N+1, so enable `default_batch_fetch_size` or use a projection (see [part 4 of the series](/en/posts/jpa-persistence-context-va-n-plus-1)).

## Interview questions

### Junior

:::interview[What's the difference between JPA and Hibernate?]{level=junior}
JPA (Jakarta Persistence) is a specification: interfaces and annotations that define how objects map to tables. Hibernate is an implementation of it (with extra features of its own). Code written against the JPA API can switch to another implementation such as EclipseLink. Spring Data JPA sits on top and generates repositories.
:::

:::interview[Why does an entity need a no-arg constructor?]{level=junior}
When reading from the database, Hibernate creates the object via reflection and then sets its fields, so it needs a no-arg constructor. It can be `protected` so outside code can't create empty objects. Hibernate also creates proxies (subclasses) for lazy loading, so the class must not be `final`.
:::

:::interview[Why shouldn't you use `ddl-auto=update` in production?]{level=junior}
It never drops or renames columns (renaming a field just adds a new column and leaves the data in the old one), doesn't migrate data, keeps no history and can't be reviewed; environments can drift apart. Production uses versioned migrations (Flyway, Liquibase) applied at deploy time, with Hibernate set to `ddl-auto=validate` so it only checks that the entities match the schema.
:::

### Mid

:::interview[What is a derived query? When do you switch to `@Query`?]{level=mid}
Spring Data parses a method name such as `findByStatusAndTeacherId` into JPQL at startup (a wrong field name stops the app from booting, so errors surface early). It's great for one or two conditions. Switch to `@Query` when the name gets long and unreadable, or you need joins or fetch joins, DTO projections, bulk updates/deletes, or database-specific features (native queries). For dynamic filters, use Specifications or Querydsl.
:::

:::interview[How do `findById` and `getReferenceById` differ?]{level=mid}
`findById` runs a SELECT right away (or uses the persistence context) and returns an `Optional`, so you know the row exists. `getReferenceById` returns a proxy holding only the id, with no query; use it when you only need to set a foreign key and want to save a SELECT. If the id doesn't exist, the error only shows up when you touch a proxy field (`EntityNotFoundException`) or when the INSERT violates the FK.
:::

:::interview[What is a connection pool? How many requests can a pool of 10 serve?]{level=mid}
A pool keeps connections that are already opened and authenticated so they can be reused, avoiding a TCP connect plus login per request. At most 10 transactions can hold a connection at once; everyone else waits up to `connection-timeout`. Throughput depends on how long each connection is held (Little's law): if a transaction holds one for 20 ms, 10 connections serve about 500 transactions per second. That's why keeping transactions short matters more than growing the pool, and an oversized pool overloads the database.
:::

### Senior

:::interview[Why does GenerationType.IDENTITY disable batch inserts? Which id strategy would you pick?]{level=senior}
With IDENTITY the id only exists after the INSERT runs, and Hibernate needs the id as soon as you persist so it can put the entity in the persistence context, so it has to insert one row at a time. SEQUENCE with a pooled optimizer pre-allocates ids, so inserts batch nicely; that's the best choice on PostgreSQL/Oracle. On MySQL you usually live with IDENTITY, or generate time-ordered ids in the application (UUID v7, Snowflake) to avoid index fragmentation, plus `Persistable` so `save` doesn't issue a needless SELECT.
:::

:::interview[How do you implement `equals`/`hashCode` for a JPA entity?]{level=senior}
Prefer an immutable natural key if there is one. With only a generated id: `equals` returns `true` for the same object, or when the id is non-null and equals the other object's id (read through the getter because proxies have empty fields, and check the type with `instanceof` because a proxy is a subclass); `hashCode` returns a class-level constant so it doesn't change when the id is assigned on persist. Avoid Lombok's `@Data`/default `@EqualsAndHashCode`, which use every field, lazy associations included.
:::

:::interview[How do you rename a column on a large table without downtime?]{level=senior}
Expand and contract over several releases, because during a rolling deploy two code versions run side by side and the schema must work with both: (1) a migration adds the new column; (2) the code writes both columns; (3) backfill old rows in small batches so the table isn't locked for long; (4) the code reads the new column; (5) stop writing the old column; (6) a later release drops it. On MySQL, check whether the `ALTER TABLE` runs online (`ALGORITHM=INSTANT/INPLACE`), or use a tool such as gh-ost or pt-online-schema-change for very large tables.
:::

## Useful phrases for interviews

- "JPA is just the specification; Hibernate is the implementation we actually run."
- "With IDENTITY generation Hibernate can't batch inserts, which is why we moved to sequences on PostgreSQL."
- "Schema changes go through Flyway migrations that we review like any other code; Hibernate only validates."
- "A bigger connection pool doesn't make the database faster; past a certain point it just adds contention."
- "We keep remote calls outside the transaction so we don't hold a connection while waiting on the network."
- "I use getReferenceById when I only need the foreign key, so we skip a pointless SELECT."
- "Once a derived query name needs more than a couple of conditions, I switch to an explicit @Query."
- "Entity equality is based on the id, with a constant hashCode so it survives the move from transient to managed."

## Summary

- ORM bridges the object-relational mismatch; JPA is the spec, Hibernate the implementation, Spring Data JPA generates repositories.
- Entities need an `@Id` and a no-arg constructor; the id strategy directly affects batch inserts.
- A connection is held for the whole transaction: size the pool by the database's cores and the number of app instances, and keep slow I/O out of transactions.
- The schema goes through Flyway/Liquibase and Hibernate only validates; applied migrations are immutable.
- `equals` by id (through the getter, with `instanceof`), a constant `hashCode`; no Lombok `@Data` on entities.

Next up: [ORM and JPA part 2: entity relationships, owning sides and mappedBy](/en/posts/jpa-quan-he-va-persistence-context).

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
