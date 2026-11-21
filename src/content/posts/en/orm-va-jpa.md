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

Typing `repository.save(entity)` is easy; using it correctly in production means understanding the layers underneath: JDBC, the connection pool, JPA, Hibernate and Spring Data. After this post you can define entities, repositories and services, and avoid three real sources of incidents: a drained pool, a schema managed by `ddl-auto`, and broken `equals`/`hashCode`. You only need basic Java and SQL (see the [Databases](/en/posts/database) series); relationships are in [part 2](/en/posts/jpa-quan-he-va-persistence-context), JPQL, `@Transactional` and locking in [part 5](/en/posts/orm-va-jpa-phan-2).

:::summary
- The layers: Spring Data JPA (generates repositories) → JPA (spec) → Hibernate (implementation) → JDBC + driver → database.
- An entity needs an `@Id`, a no-arg constructor (`protected`), no `final`; store enums with `EnumType.STRING`.
- `IDENTITY` disables batch inserts; `SEQUENCE` batches; if you use UUIDs, pick time-ordered v7.
- A connection is held for the whole transaction, not just while SQL runs. A bigger pool doesn't make the database faster.
- Production: Flyway/Liquibase + `ddl-auto=validate`; applied migrations are immutable.
- `equals` by id (through the getter, with `instanceof`), a constant `hashCode`; no Lombok `@Data` on entities.
- Trap #1: calling a slow API inside `@Transactional` drains the pool.

**Picture it:** an ORM is an interpreter between two languages (objects and tables); a connection pool is a counter with 10 clerks, and every customer who lingers makes the next one queue.
:::

::::sheet
### What ORM solves
An `ArrayList` loses data on restart and can't be shared between instances. A database fixes that, but objects and tables don't line up; an **ORM** converts object ↔ row in both directions.

| Java | Relational |
| --- | --- |
| Identity `==`, `equals` | primary key |
| `course.getTeacher()` | foreign key + JOIN |
| Inheritance | none |

### The layers underneath
**JPA** is a specification and doesn't run on its own; **Hibernate** is the default implementation; **Spring Data JPA** generates repositories from interfaces.

```mermaid
flowchart TD
  SD["Spring Data JPA: repositories"] --> JPA["JPA: spec, annotations"]
  JPA --> HB["Hibernate: implementation"]
  HB --> J["JDBC + driver"]
  J --> DB[("MySQL")]
```

### Entity, repository, service
An entity needs `@Id`, a `protected` no-arg constructor and no `final`. The repository is just an interface; the service holds business logic, `@Transactional` and the mapping to **DTOs**.

```java
@Entity
public class Course {
    @Id @GeneratedValue(strategy = IDENTITY)
    private Long id;
    @Enumerated(EnumType.STRING)
    private CourseStatus status;
    protected Course() {}
}
interface CourseRepository
    extends JpaRepository<Course, Long> {}
```

### Choosing an id strategy
`@GeneratedValue` picks **how ids are generated**, and that decides whether inserts can be batched.

| Strategy | Batch insert | Note |
| --- | --- | --- |
| `IDENTITY` | no | INSERTs at once to learn the id |
| `SEQUENCE` | yes | pre-fetches a block of ids |
| UUID | yes | pick time-ordered v7 |

### Pool and schema in production
A connection is held for **the whole transaction**, not just while SQL runs. Schema changes go through versioned migrations.

- Short transactions matter more than a big pool
- Pool size is system-wide: 10 pods × 20 = 200
- Flyway/Liquibase + `ddl-auto=validate`
- An applied migration is immutable; add a new file

### Remember
- Store enums with `EnumType.STRING`, not `ORDINAL`.
- `equals` by id, constant `hashCode`.
- No Lombok `@Data` on entities.
- Since Boot 3, use `jakarta.persistence.*`.
### Interview points
- JPA vs Hibernate? → JPA is the spec, Hibernate the implementation.
- Why does `IDENTITY` disable batching? → It must INSERT immediately to get the id.
- `findById` or `getReferenceById`? → Need data: findById; just setting an FK: reference.
### Common mistakes
- Calling a slow API inside `@Transactional`, holding connections until the pool drains.
- Using `ddl-auto=update` in production; schemas drift between environments.
- Editing an applied migration; Flyway fails with a checksum mismatch.
::::

## 1. The problem: why we need a database

**Key idea:** data kept in an `ArrayList` disappears on restart, is capped by RAM and can't be shared between instances. A database fixes all three, and adds safe concurrent access and flexible queries.

Take a hotel (or course) app that keeps rooms, staff and guests in `ArrayList`s:

- **Data is lost** on a crash or restart, because RAM is volatile.
- **Capacity is limited**: RAM is far smaller and pricier than disk.
- **It doesn't scale**: two instances behind a load balancer each hold their own, diverging copy.
- **Missing**: safe concurrent access (transactions, locks) and flexible querying (filters, joins, aggregates).

```mermaid
flowchart LR
  A[Spring Boot app] --> R[Repository / JPA]
  R --> H[Hibernate]
  H --> J[JDBC API]
  J --> D[Database driver<br/>mysql-connector-j]
  D -->|MySQL wire protocol| DB[(MySQL)]
```

## 2. Terminology

**Key idea:** the driver talks to the database, JDBC is the standard interface on top of drivers, an ORM converts objects ↔ rows, JPA is Java's ORM specification, and Hibernate implements JPA.

### 2.1. Database driver and JDBC

**Key idea:** the driver handles each database's own wire protocol; JDBC is the standard set of interfaces every driver implements, so the code above it stays database-agnostic.

- **The driver** handles: the protocol, security (authentication, TLS), errors (error codes, dropped connections), performance (prepared statements, compression, batching).
- **JDBC**: `Connection`, `PreparedStatement`, `ResultSet`. Each database ships its own driver (`mysql-connector-j`, `postgresql`).
- **A connection pool** (the slides skip it, production always has one; Spring Boot defaults to **HikariCP**): a TCP connect plus authentication costs milliseconds to tens of milliseconds, so the pool keeps connections ready for reuse. Too small and requests queue; too large and the database drowns.

Plain JDBC means writing SQL, mapping the `ResultSet` and managing connections by hand, hundreds of times over. That's why ORMs exist:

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

**Key idea:** **ORM (Object-Relational Mapping)** automatically converts between Java objects and table rows, in both directions. It exists because the two models don't line up (the *object-relational impedance mismatch*).

| Java | Relational |
| --- | --- |
| Objects have identity (`==`) and equality (`equals`) | Rows are identified by a primary key |
| A reference `course.getTeacher()` | A foreign key `teacher_id` + a JOIN |
| A collection `teacher.getCourses()` | Doesn't exist; you query back through the FK |
| Inheritance | No such concept |
| Free navigation of an object graph | Every "hop" is a query |

### 2.3. JPA and Hibernate

**Key idea:** JPA is a specification (interfaces + annotations) and runs nothing by itself. Hibernate is the implementation Spring Boot uses by default. Spring Data JPA sits on top and generates repositories from interfaces.

- **JPA** (Java Persistence API, now **Jakarta Persistence**): `EntityManager`, `@Entity`, `@OneToMany`... describe how objects map to tables and how to work with them.
- **Hibernate**: the most popular implementation. Others: EclipseLink, OpenJPA.
- **Spring Data JPA**: generates repositories, derives queries from method names, handles pagination.

```mermaid
flowchart TB
  SD[Spring Data JPA<br/>JpaRepository, derived queries] --> JPA[JPA spec<br/>EntityManager, annotations]
  JPA --> HB[Hibernate<br/>implementation]
  HB --> JDBC[JDBC + driver]
```

Since Spring Boot 3 the package is `jakarta.persistence.*`; old code using `javax.persistence.*` won't compile on Boot 3+.

What JPA/Hibernate gives you:

- **ORM**: entity-to-table mapping.
- **JPQL**: queries over entities that Hibernate translates to your database's SQL (more in [part 5 of the series](/en/posts/orm-va-jpa-phan-2)).
- **Schema generation** (`spring.jpa.hibernate.ddl-auto`): handy while learning, **never `update`/`create` in production** (see section 3.7).
- **Performance features**: the first-level cache (the persistence context — the set of entities Hibernate keeps loaded within one transaction), the second-level cache, lazy loading, batching, dirty checking (detecting changed fields to generate UPDATEs).
- **Spring integration**: declarative transactions, repositories, exception translation.

## 3. Getting started

**Key idea:** you need two dependencies, an entity, a repository interface and a service with `@Transactional`. The mistakes hide in the details: id strategy, pool size, schema management, `equals`/`hashCode`.

### 3.1. Setup

**Key idea:** add the Spring Data JPA starter and the MySQL driver, declare the datasource in `application.yml`; Spring Boot infers the driver class and (since Hibernate 6) the dialect.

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

You usually don't need `driver-class-name`: Spring Boot infers it from the URL.

:::til[Hibernate 6 detects the dialect itself; you don't need `hibernate.dialect`]{level=junior}
Since Hibernate 6 (Spring Boot 3), the dialect (each database's flavour of SQL) is inferred from the JDBC connection's metadata. `MySQL8Dialect` is deprecated and folded into `MySQLDialect`. The line `spring.jpa.database-platform=org.hibernate.dialect.MySQL8Dialect` from older tutorials only produces a deprecation warning on Boot 3, so just delete it.
:::

### 3.2. Defining an entity

**Key idea:** an entity is a class with `@Entity`, `@Id` and a no-arg constructor. The three choices that matter most: the id strategy, enums stored as `STRING`, and no Lombok `@Data`.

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

| Annotation / rule | Meaning |
| --- | --- |
| `@Entity` | A JPA-managed class |
| `@Id` | The primary key, **mandatory** |
| `@Table` | The table name; without it Spring Boot turns `CourseCategory` into `course_category` |
| `@Transient` | A field that isn't persisted |
| No-arg constructor | Hibernate instantiates via reflection when reading from the database. `protected` is enough and better than `public`, because other code can't create half-empty objects |
| No `final` (class or methods) | Hibernate creates proxies (subclasses) for lazy loading |

:::tradeoff[JPA id generation: `IDENTITY` vs `SEQUENCE` vs `UUID`]{level=mid}
The slides describe `@GeneratedValue` as "marks an auto-increment field"; it really **chooses an id generation strategy**:

- `IDENTITY`: the database's auto-increment, common with MySQL. Hibernate must run the INSERT immediately to learn the id, which **disables JDBC batch inserts**.
- `SEQUENCE`: a database sequence (PostgreSQL, Oracle). Hibernate pre-allocates a block of ids (pooled optimizer, `allocationSize=50`), so inserts can be batched. The best choice when the database supports it. MySQL has no sequences; Hibernate emulates them with a table, which is slow.
- `UUID`: ids generated in the application. Random UUID v4 fragments InnoDB's B-tree index; use a time-ordered one (UUID v7).
:::

:::pitfall[`EnumType.ORDINAL` corrupts old data when you insert an enum constant]{level=junior}
Use `@Enumerated(EnumType.STRING)` instead of the default `ORDINAL`. With `ORDINAL`, JPA stores the constant's position, so inserting a new constant in the middle silently corrupts existing data.
:::

:::pitfall[Lombok `@Data` on an entity causes hidden queries and `StackOverflowError`]{level=mid}
The `toString`/`hashCode` that `@Data` generates walk lazy associations, triggering surprise queries, `LazyInitializationException`, or a `StackOverflowError` on bidirectional relationships.
:::

:::pitfall[A `hashCode` based on a generated id makes entities "vanish" from a `HashSet`]{level=senior}
The id is `null` before persist, so an id-based `hashCode` changes after saving and the object "vanishes" from a `HashSet`. Safe options: an immutable natural key if you have one, or compare by id while returning a class-constant `hashCode` (section 3.8).
:::

### 3.3. Defining a repository

**Key idea:** declare an interface extending `JpaRepository<Entity, IdType>`; Spring Data generates the implementation at startup and derives queries from method names (derived queries).

```java
public interface CourseRepository extends JpaRepository<Course, Long> {

    List<Course> findByStatus(CourseStatus status);

    Optional<Course> findByTitleIgnoreCase(String title);

    Page<Course> findByTeacherId(Long teacherId, Pageable pageable);

    boolean existsByTitle(String title);
}
```

- The implementation is a proxy backed by `SimpleJpaRepository`, with `save`, `findById`, `findAll`, `deleteById`, paging and sorting out of the box.
- **Derived queries**: Spring Data parses names such as `findByStatus` into JPQL.
- The slides say to add `@Repository`; for an interface extending `JpaRepository` that's **unnecessary** (Spring Data detects it, exception translation is already in place). `@Repository` is for hand-written DAO classes.
- `save()` calls `persist` when the entity counts as new (usually a `null` id), otherwise `merge`, which copies its **whole** state onto the database row. Bind a form straight to the entity and call `save()`, and every column not on the form becomes `null`.

:::pitfall[A derived `deleteBy...` query loads every entity and deletes them one by one]{level=mid}
`deleteByStatus(...)` (or `removeBy...`) **SELECTs the matching entities and calls `remove` on each one**, so cascades and lifecycle callbacks still run. Deleting 10,000 rows = one SELECT + 10,000 DELETEs, and the method must run inside `@Transactional`. For a single `DELETE ... WHERE`, use `@Modifying @Query` (which in turn bypasses cascades and the persistence context; details in [part 5 of the ORM series](/en/posts/orm-va-jpa-phan-2)).
:::

:::tradeoff[`findById` vs `getReferenceById`]{level=mid}
- `findById(id)`: SELECTs right away (or serves from the persistence context) and returns an `Optional`, so you know the row exists. Use it when you need the data or a clean 404.
- `getReferenceById(id)` (formerly `getOne`/`getById`, now deprecated): returns a **proxy** holding only the id, with no SELECT. Ideal when you just set a foreign key: `course.setTeacher(teacherRepository.getReferenceById(teacherId))`. The catch: a missing id surfaces late, as an `EntityNotFoundException` when you touch a proxy field or an FK violation on INSERT.
- Rule of thumb: need the data or an early error? `findById`. Only need a reference to write an FK? `getReferenceById`.
:::

### 3.4. Defining a service

**Key idea:** the service holds business logic and the transaction boundary (`@Transactional`), and receives its dependencies through the constructor.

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

The slides use `@Autowired` on a field; prefer **constructor injection**: fields can be `final`, there's no "not yet injected" state, tests don't need Spring, and a class with too many dependencies shows it right in the constructor. With a single constructor you don't need `@Autowired`. More in [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection).

### 3.5. The layers: Controller, DTO, Service, Repository, Entity

**Key idea:** DTOs travel between Client, Controller and Service; entities travel between Service, Repository and the database. The service is the only place that sees both, so map entities to DTOs there, while the transaction is still open.

| Component | Its job | Works with |
| --- | --- | --- |
| **Controller** | Receives HTTP requests, maps endpoints (`@GetMapping`...), validates input, calls the service, returns the response. No business logic. | DTOs |
| **DTO** (Data Transfer Object) | Carries data between client and server, and between controller and service. Holds only the fields the use case needs, so the entity's **sensitive fields stay hidden** (passwords, internal states). | Controller, Service |
| **Service** | Business logic, transaction boundaries, calls repositories, converts entity ↔ DTO. | DTOs above, entities below |
| **Repository** | Queries and changes data. | Entities |
| **Entity** | A class mapped to a table. | Repository, ORM |

```mermaid
flowchart LR
  C[Client] <-->|JSON = DTO| CT[Controller]
  CT <-->|DTO| SV[Service]
  SV <-->|Entity| RP[Repository]
  RP <-->|"Entity ↔ SQL (Hibernate)"| DB[(Database)]
```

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
- **In the service**: the controller never holds an entity, LAZY associations are read while the transaction is open so there's no `LazyInitializationException`, and you can switch `open-in-view` off. The cost: the service returns API-shaped types (`CourseResponse`); when one service serves several kinds of client, add an internal DTO layer or a mapper (MapStruct).
- **In the controller**: the service looks "cleaner" and returns entities, but the controller reads LAZY associations after the transaction has closed, so you must pre-fetch everything or enable open-in-view (holding a connection for the whole request).
- My default: services take and return DTOs; read-only screens query straight into DTO projections.
:::

Why not return entities directly (leaked `password`, JSON recursion on bidirectional relationships, LAZY proxy errors) is shown with real runs in [part 3 of the series](/en/posts/jpa-anh-xa-e-learning-va-json). The package layout of a complete project is in [Designing REST APIs with Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot) (section 4.1).

### 3.6. The connection pool: configuring HikariCP

**Key idea:** Spring holds a connection **for the whole transaction**, not just while SQL runs. So short transactions matter more than a big pool, and a big pool doesn't make the database faster.

- Spring borrows a connection when a transaction starts (or when a repository queries outside one) and returns it when the transaction ends.
- A database only truly runs about as many things in parallel as it has CPU cores (plus slack for disk waits); beyond that, connections just fight over CPU, locks and memory.
- The pool size budget is for **the whole system**, divided by the number of application instances.

::::deep[HikariCP settings, the sizing formula and the metrics to watch]
| Setting (`spring.datasource.hikari.*`) | Default | Meaning |
| --- | --- | --- |
| `maximum-pool-size` | 10 | Maximum number of connections, idle ones included |
| `minimum-idle` | same as `maximum-pool-size` | HikariCP recommends leaving it: a fixed-size pool |
| `connection-timeout` | 30000 ms | Wait longer than this for a connection and you get `SQLTransientConnectionException` |
| `max-lifetime` | 1800000 ms (30 min) | Retire and replace old connections; keep it a few minutes below any DB or proxy/firewall timeout |

HikariCP's starting formula: `connections = core_count * 2 + effective_spindle_count`. An 8-core database on SSDs wants roughly 16-20 connections for the whole system. 10 pods with a pool of 20 each is 200 connections to one database, more than MySQL's default `max_connections` of 151.

Before raising the pool size, look at `hikaricp.connections.pending` and `hikaricp.connections.acquire` (Micrometer via Actuator) to see whether requests are actually waiting for connections.
::::

:::pitfall[Calling a remote API inside `@Transactional` holds a connection and drains the pool]{level=senior}
A `@Transactional` method that calls a payment service over HTTP for 2 seconds holds a connection for those 2 seconds, even though it runs no SQL. With a pool of 10, ten concurrent requests are enough: the eleventh waits and then fails with `SQLTransientConnectionException: ... Connection is not available, request timed out after 30000ms`. Spring grabs the connection as soon as the method is entered (to switch off autocommit), not at the first SQL statement. The fix: make remote calls **before or after** the transaction, and always set timeouts on the HTTP client.
:::

### 3.7. Managing the schema: Flyway instead of `ddl-auto`

**Key idea:** production uses versioned migrations (Flyway/Liquibase): every schema change is a numbered SQL file, reviewed like code, applied exactly once per environment. Hibernate is set to `ddl-auto=validate`.

- `ddl-auto` takes `none`, `validate`, `update`, `create`, `create-drop`. Spring Boot defaults to `create-drop` for embedded databases (H2) when there's no Flyway/Liquibase, and to `none` for real databases.
- Flyway records the history in a `flyway_schema_history` table, with a checksum (a fingerprint of the content) of each file.
- Add `org.flywaydb:flyway-core` (plus `flyway-mysql` for MySQL); Spring Boot runs the migrations at startup, **before** Hibernate validates.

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

:::tradeoff[`ddl-auto=update` vs Flyway vs Liquibase]{level=mid}
- `ddl-auto=update`: no SQL to write, but it never drops or renames columns (renaming a field adds a new column and strands the data in the old one), doesn't migrate data, keeps no history, can't be reviewed, and lets environments drift. Only for prototypes.
- Flyway: plain SQL files, readable at a glance. Rolling back means a new forward migration (undo migrations are a paid feature).
- Liquibase: XML/YAML/SQL changelogs, declarative rollback, SQL generation for many databases; more powerful, more complex.
:::

:::pitfall[Editing a migration that has already run stops the app from starting]{level=mid}
Change `V1__create_courses.sql` after it has run, and the next startup fails with `Validate failed: Migrations have failed validation` (checksum mismatch). Applied migrations are immutable: to change something, add a new `V3__...` file. Only reach for `flyway repair` when you know exactly why (say, you edited a comment).
:::

### 3.8. `equals` and `hashCode` on entities

**Key idea:** entities often live in `Set`s, so `equals`/`hashCode` must hold in every state: before persist (null id), after persist, and as a proxy. Use an immutable natural key if there is one; with only a generated id, `equals` by id and a constant `hashCode`.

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
- An immutable natural key (ISBN, a business-assigned course code, an email that can't change) beats the approach above; base both `equals` and `hashCode` on it.

::::deep[Why a constant `hashCode` is acceptable, and the proxy trap in `equals`]
A constant `hashCode` means the object never lands in the "wrong" bucket once its id is assigned. The cost is that every entity of the class shares one bucket, so a huge `HashSet` degrades to a linear scan; acceptable because in-memory entity collections are usually small. Use `Course.class.hashCode()` rather than `getClass().hashCode()`, because a proxy's class differs from the entity class.

:::pitfall[Reading a Hibernate proxy's fields directly in `equals` always gives `null`]{level=senior}
For a lazy association, `course.getTeacher()` returns a **proxy** (a Hibernate-generated subclass) whose own fields are never populated; only method calls are forwarded to the real object. So `id.equals(other.id)` reads the proxy's `id` field, always `null`, and the comparison is wrong. Go through the getter `other.getId()` (Hibernate returns a proxy's id without a query), and check the type with `instanceof` instead of `getClass() != o.getClass()`.
:::
::::

## Exercises

All exercises across the three ORM lessons build on the **e-learning** pet project (another edition of the course uses a **hotel management** brief with Hotel, Room and Employee; the approach is identical). The full brief is in [Hands-on pet project](/en/posts/pet-project-thuc-hanh).

### Exercise 1: Create an entity for every table

**Task (paraphrased):** for each table in the pet project's database design, create a matching entity.

::::deep[Solution to Exercise 1: the entity list and the `Teacher` entity]
Following the course's E-Learning schema (rebuilt in full in [part 3 of the series](/en/posts/jpa-anh-xa-e-learning-va-json)), create `User`, `FullName`, `Admin`, `Teacher`, `Course`, `Chapter`, `Lesson`, `UserCourse`, `UserCourseLesson` and `Address`.

- Each has `@Id` + `@GeneratedValue` (except `UserCourse`, which uses an `@EmbeddedId` composite key) and a `protected` no-arg constructor.
- Status and lesson-type columns are enums stored with `EnumType.STRING`.
- No column named `order`, since it clashes with an SQL keyword.
- Relationships aren't needed yet (that's Exercise 4). Here is `Teacher`, a table with no foreign keys:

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
::::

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

Not every entity needs its own repository: a child that only lives inside an aggregate (like `FullName`, cascaded from `User`) is handled through its parent. That's DDD's *aggregate root* idea.

### Exercise 3: Replace the echo endpoints with real data (CRUD)

**Task (paraphrased):** the endpoints defined in the REST lesson (which currently echo their input) must now read and write the real database. The other edition of the course asks for the same thing: full CRUD for each main entity (hotels, rooms, staff...).

::::deep[Solution to Exercise 3: a CRUD `CourseService`]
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

Points worth noticing:

- `update` doesn't call `save` (dirty checking).
- `create` uses `getReferenceById` to skip a SELECT.
- `search` is paginated from day one.
- A missing course throws an exception that a `@RestControllerAdvice` turns into a 404.
- If `CourseResponse.from` reads `course.getTeacher().getName()` inside `search`, you get N+1, so enable `default_batch_fetch_size` or use a projection (see [part 4 of the series](/en/posts/jpa-persistence-context-va-n-plus-1)).
::::

## Remember

- Explain which layer JPA, Hibernate and Spring Data JPA each sit at.
- Know why `IDENTITY` loses batch inserts, and when to pick `SEQUENCE` or UUID v7.
- Explain why a bigger pool doesn't speed up the database, and why an HTTP call inside `@Transactional` drains the pool.
- Know why production uses Flyway + `validate`, and what happens when you edit an applied migration.
- Write a safe `equals`/`hashCode` for an entity that only has a generated id.

## Interview questions

### Junior

:::interview[What's the difference between JPA and Hibernate?]{level=junior}
**JPA is a specification; Hibernate is one implementation of it.**

JPA (Jakarta Persistence) is a set of interfaces and annotations that define how objects map to tables. Hibernate implements it and adds features of its own. Code written against the JPA API can switch to another implementation such as EclipseLink. Spring Data JPA sits on top and generates repositories.
:::

:::interview[Why does an entity need a no-arg constructor?]{level=junior}
**Because Hibernate creates the object via reflection when reading from the database, then sets its fields.**

The constructor can be `protected` so outside code can't create empty objects. Hibernate also creates proxies (subclasses) for lazy loading, so the class must not be `final`.
:::

:::interview[Why shouldn't you use `ddl-auto=update` in production?]{level=junior}
**Because it never drops or renames columns, doesn't migrate data, keeps no history and can't be reviewed.**

Renaming a field just adds a new column and leaves the data in the old one; environments can drift apart. Production uses versioned migrations (Flyway, Liquibase) applied at deploy time, with Hibernate set to `ddl-auto=validate` so it only checks that the entities match the schema.
:::

### Mid

:::interview[What is a derived query? When do you switch to `@Query`?]{level=mid}
**A derived query is one Spring Data generates from the method name; switch to `@Query` when the name gets too long or needs something a name can't express.**

Spring Data parses a name such as `findByStatusAndTeacherId` into JPQL at startup (a wrong field name stops the app from booting, so errors surface early). It's great for one or two conditions. Switch to `@Query` for joins or fetch joins, DTO projections, bulk updates/deletes, or database-specific features (native queries). For dynamic filters, use Specifications or Querydsl.
:::

:::interview[How do `findById` and `getReferenceById` differ?]{level=mid}
**`findById` SELECTs right away and returns an `Optional`; `getReferenceById` returns a proxy holding only the id, with no query.**

`findById` (or the persistence context) tells you for sure the row exists. Use `getReferenceById` when you only need to set a foreign key and want to save a SELECT. If the id doesn't exist, the error only shows up when you touch a proxy field (`EntityNotFoundException`) or when the INSERT violates the FK.
:::

:::interview[What is a connection pool? How many requests can a pool of 10 serve?]{level=mid}
**A pool keeps opened connections for reuse; how many requests it serves depends on how long each transaction holds a connection, not just on the number 10.**

The pool avoids a TCP connect plus login per request. At most 10 transactions hold a connection at once; everyone else waits up to `connection-timeout`. By Little's law, if a transaction holds one for 20 ms, 10 connections serve about 500 transactions per second. That's why keeping transactions short matters more than growing the pool, and an oversized pool overloads the database.
:::

:::interview[How do Hibernate, JdbcTemplate and MyBatis differ? When do you pick each?]{level=mid}
**Hibernate/JPA is an ORM: you work with entities, and the framework generates SQL, tracks changes and manages relationships. JdbcTemplate and MyBatis are SQL mappers: you write the SQL, and the framework only binds parameters and maps results to objects.**

| | Hibernate / JPA | MyBatis | JdbcTemplate |
| --- | --- | --- | --- |
| Who writes SQL | the framework (JPQL, derived queries) | you, in XML or annotations | you, in Java code |
| Dirty checking, cascade, lazy loading | yes | no | no |
| Main risk | hidden SQL: N+1, surprise flushes | long SQL you maintain yourself | lots of boilerplate |
| Good for | CRUD, rule-heavy domain models | complex queries, reports, existing schemas | a few simple statements, batches |

In a Spring Boot project I usually use JPA for aggregate-based writes. Complex read queries (reports, window functions) go through native queries, JdbcTemplate or jOOQ. All three prevent SQL injection equally well with bind parameters; the difference is how clearly you can see the SQL.
:::

:::interview[How do you insert 1,000 or 1,000,000 rows quickly?]{level=mid}
**Cut round trips and commits: put many rows in one statement or use JDBC batching and commit in chunks; for millions of rows, use the database's bulk loader.**

- Thousands of rows: `JdbcTemplate.batchUpdate`, or Hibernate `hibernate.jdbc.batch_size` (no IDENTITY ids, `flush()` + `clear()` after each chunk). Use one transaction, don't commit row by row.
- MySQL Connector/J only really combines a batch with `rewriteBatchedStatements=true`: the driver rewrites it into `INSERT ... VALUES (...), (...)`. Without the flag, the batch still goes one statement at a time. The PostgreSQL driver has a similar `reWriteBatchedInserts=true`.
- Millions of rows: `COPY ... FROM STDIN` (PostgreSQL, via `CopyManager`) or `LOAD DATA INFILE` (MySQL), many times faster than INSERT. When loading a new table, create indexes after the load.
- Chunk into a few thousand rows so no transaction grows too big (undo/WAL, long-held locks, replication lag).
:::

### Senior

:::interview[Why does GenerationType.IDENTITY disable batch inserts? Which id strategy would you pick?]{level=senior}
**Because the id only exists after the INSERT runs, and Hibernate needs it as soon as you persist, so it inserts one row at a time.**

Hibernate needs the id to put the entity in the persistence context. SEQUENCE with a pooled optimizer pre-allocates ids, so inserts batch nicely; that's the best choice on PostgreSQL/Oracle. On MySQL you usually live with IDENTITY, or generate time-ordered ids in the application (UUID v7, Snowflake) to avoid index fragmentation, plus `Persistable` so `save` doesn't issue a needless SELECT.
:::

:::interview[How do you implement `equals`/`hashCode` for a JPA entity?]{level=senior}
**Prefer an immutable natural key; with only a generated id, `equals` on a non-null id and a class-level constant `hashCode`.**

`equals` returns `true` for the same object, or when the id is non-null and equals the other object's id. Read through the getter because proxies have empty fields, and check the type with `instanceof` because a proxy is a subclass. A constant `hashCode` doesn't change when the id is assigned on persist. Avoid Lombok's `@Data`/default `@EqualsAndHashCode`, which use every field, lazy associations included.
:::

:::interview[How do you rename a column on a large table without downtime?]{level=senior}
**Expand and contract over several releases, because during a rolling deploy two code versions run side by side and the schema must work with both.**

1. A migration adds the new column.
2. The code writes both columns.
3. Backfill old rows in small batches so the table isn't locked for long.
4. The code reads the new column.
5. Stop writing the old column.
6. A later release drops it.

On MySQL, check whether the `ALTER TABLE` runs online (`ALGORITHM=INSTANT/INPLACE`), or use gh-ost or pt-online-schema-change for very large tables.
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

Next up: [ORM and JPA part 2: entity relationships, owning sides and mappedBy](/en/posts/jpa-quan-he-va-persistence-context).

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
