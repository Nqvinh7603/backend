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

`repository.save(entity)` is easy; using it well in production means knowing JDBC, the pool, JPA, Hibernate and Spring Data. This post builds entities, repositories and services while avoiding three incidents: a drained pool, a `ddl-auto`-managed schema, broken `equals`/`hashCode`. You need basic Java and SQL ([Databases](/en/posts/database)); relationships are in [part 2](/en/posts/jpa-quan-he-va-persistence-context), JPQL, `@Transactional` and locking in [part 5](/en/posts/orm-va-jpa-phan-2).

:::summary
- The layers: Spring Data JPA (generates repositories) → JPA (spec) → Hibernate (implementation) → JDBC + driver → database.
- An entity needs an `@Id`, a no-arg constructor (`protected`), no `final`; store enums with `EnumType.STRING`.
- `IDENTITY` disables batch inserts; `SEQUENCE` batches; if you use UUIDs, pick time-ordered v7.
- A connection is held for the whole transaction; a bigger pool doesn't make the database faster.
- Production: Flyway/Liquibase + `ddl-auto=validate`; applied migrations are immutable.
- `equals` by id (through the getter, `instanceof`), a constant `hashCode`; no Lombok `@Data` on entities.
- Trap #1: calling a slow API inside `@Transactional` drains the pool.

**Picture it:** an ORM interprets between objects and tables; a pool is a counter with 10 clerks, and anyone who lingers makes others queue.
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

**Key idea:** data in an `ArrayList` disappears on restart, is capped by RAM and can't be shared between instances.

```mermaid
flowchart LR
  A[Spring Boot app] --> R[Repository / JPA]
  R --> H[Hibernate]
  H --> J[JDBC API]
  J --> D[Database driver<br/>mysql-connector-j]
  D -->|MySQL wire protocol| DB[(MySQL)]
```

::::deep[How keeping data in an `ArrayList` breaks]
Take a hotel (or course) app that keeps rooms, staff and guests in `ArrayList`s:

- **Data is lost** on a crash or restart, because RAM is volatile.
- **Capacity is limited**: RAM is far smaller and pricier than disk.
- **It doesn't scale**: two instances behind a load balancer each hold their own, diverging copy.
- **Missing**: safe concurrent access (transactions, locks) and flexible querying (filters, joins, aggregates).
::::

## 2. Terminology

**Key idea:** the driver talks to the database, JDBC is the standard interface, JPA is the ORM spec, Hibernate implements JPA.

### 2.1. Database driver and JDBC

| Component | What it handles |
| --- | --- |
| **Driver** | The database's own wire protocol (`mysql-connector-j`, `postgresql`) |
| **JDBC** | Standard interfaces: `Connection`, `PreparedStatement`, `ResultSet` |
| **Connection pool** | Keeps connections ready for reuse; Boot defaults to **HikariCP** |

Plain JDBC means writing SQL, mapping the `ResultSet` and managing connections by hand; that's why ORMs exist:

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

**ORM (Object-Relational Mapping)** converts objects ↔ rows, because the two models don't line up (the *object-relational impedance mismatch*).

For example, `course.getTeacher()` becomes a foreign key `teacher_id` + JOIN; tables have no inheritance.

### 2.3. JPA and Hibernate

| Layer | What it is |
| --- | --- |
| **JPA** (**Jakarta Persistence**) | A spec: `EntityManager`, `@Entity`, `@OneToMany`...; runs nothing itself |
| **Hibernate** | Boot's default implementation |
| **Spring Data JPA** | Generates repositories, derives queries from method names, pagination |

```mermaid
flowchart TB
  SD[Spring Data JPA<br/>JpaRepository, derived queries] --> JPA[JPA spec<br/>EntityManager, annotations]
  JPA --> HB[Hibernate<br/>implementation]
  HB --> JDBC[JDBC + driver]
```

Since Boot 3, use `jakarta.persistence.*`, not `javax.persistence.*`. `spring.jpa.hibernate.ddl-auto` generates the schema: **never `update`/`create` in production** (section 3.7).

::::deep[Drivers, pools and what JPA/Hibernate gives you]
| Java | Relational |
| --- | --- |
| Identity (`==`), equality (`equals`) | Primary key |
| `course.getTeacher()` | Foreign key `teacher_id` + JOIN |
| Collection `teacher.getCourses()` | Query back through the FK |
| Inheritance | None |
| Navigating an object graph | Every hop is a query |

| JPA/Hibernate feature | Note |
| --- | --- |
| ORM | Entity-to-table mapping |
| JPQL | Queries over entities, translated to your database's SQL ([part 5 of the series](/en/posts/orm-va-jpa-phan-2)) |
| Schema generation | Handy while learning |
| Performance features | First- and second-level cache, lazy loading, batching, dirty checking |
| Spring integration | Declarative transactions, repositories, exception translation |

- The driver also handles security (authentication, TLS), errors (error codes, dropped connections) and performance (prepared statements, compression, batching), so code above JDBC stays database-agnostic.
- The pool is rarely mentioned, but production always has one: a TCP connect plus authentication costs milliseconds to tens of milliseconds. Too small and requests queue; too large and the database drowns.
- Plain JDBC repeats the same code hundreds of times over.
- Other JPA implementations: EclipseLink, OpenJPA.
- The first-level cache is the persistence context: the set of entities Hibernate keeps loaded within one transaction. Dirty checking detects changed fields to generate UPDATEs.
- Old code using `javax.persistence.*` won't compile on Boot 3+.
::::

## 3. Getting started

**Key idea:** two dependencies, an entity, a repository interface, a `@Transactional` service; mistakes hide in the id, pool, schema and `equals`/`hashCode`.

### 3.1. Setup

The Spring Data JPA starter, the MySQL driver, a datasource in `application.yml`:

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
Since Hibernate 6 (Boot 3), the dialect is inferred from the JDBC connection's metadata; `MySQL8Dialect` is deprecated and folded into `MySQLDialect`. Delete the line `spring.jpa.database-platform=org.hibernate.dialect.MySQL8Dialect` from older tutorials.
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

`@Id` is **mandatory**; no `final` on the class or methods, so Hibernate can proxy for lazy loading.

:::tradeoff[JPA id generation: `IDENTITY` vs `SEQUENCE` vs `UUID`]{level=mid}
`@GeneratedValue` **chooses an id generation strategy**; it doesn't just "mark an auto-increment field".

| Strategy | Where the id comes from | Batch insert |
| --- | --- | --- |
| `IDENTITY` | Auto-increment (MySQL); must INSERT at once to learn the id | **Disabled** |
| `SEQUENCE` | A sequence (PostgreSQL, Oracle), pre-allocates a block of ids (`allocationSize=50`) | Yes, the best choice |
| `UUID` | Generated in the app; v4 fragments InnoDB's B-tree, use v7 | Yes |
:::

:::pitfall[`EnumType.ORDINAL` corrupts old data when you insert an enum constant]{level=junior}
`ORDINAL` (the default) stores the position: insert a constant in the middle and old data is silently wrong. Use `@Enumerated(EnumType.STRING)`.
:::

:::pitfall[Lombok `@Data` on an entity causes hidden queries and `StackOverflowError`]{level=mid}
The generated `toString`/`hashCode` walk lazy associations: surprise queries, `LazyInitializationException`, a `StackOverflowError` on bidirectional relationships.
:::

:::pitfall[A `hashCode` based on a generated id makes entities "vanish" from a `HashSet`]{level=senior}
The id is `null` before persist, so `hashCode` changes after saving. The fix is in section 3.8.
:::

::::deep[Entity details and id strategies]
| Annotation / rule | Meaning |
| --- | --- |
| `@Id` | The primary key, **mandatory** |
| `@Table` | Omitted: `CourseCategory` becomes `course_category` |
| No-arg constructor | Hibernate instantiates via reflection; `protected` is enough |
| No `final` (class, methods) | Hibernate creates proxies (subclasses) for lazy loading |

- `@Entity`: a JPA-managed class. `@Table` sets the table name; without it Spring Boot converts the class name to snake_case. `@Transient`: a field that isn't persisted.
- The no-arg constructor is used when reading from the database; `protected` beats `public` because other code can't create half-empty objects.
- `IDENTITY` is common with MySQL; enums as `STRING` and no Lombok `@Data` are the other two choices that matter most on an entity.
- `SEQUENCE` uses the pooled optimizer. MySQL has no sequences; Hibernate emulates them with a table, which is slow.
- For UUIDs, pick a time-ordered one (UUID v7).
::::

### 3.3. Defining a repository

Extend `JpaRepository<Entity, IdType>`; Spring Data generates the implementation and derives queries from method names (derived queries).

```java
public interface CourseRepository extends JpaRepository<Course, Long> {

    List<Course> findByStatus(CourseStatus status);

    Optional<Course> findByTitleIgnoreCase(String title);

    Page<Course> findByTeacherId(Long teacherId, Pageable pageable);

    boolean existsByTitle(String title);
}
```

- An interface extending `JpaRepository` **doesn't need** `@Repository`.
- `save()` on an existing entity calls `merge`, copying its **whole** state: bind a form straight to the entity and missing columns become `null`.

:::pitfall[A derived `deleteBy...` query loads every entity and deletes them one by one]{level=mid}
`deleteByStatus(...)` (or `removeBy...`) **SELECTs, then calls `remove` on each entity**: 10,000 rows = one SELECT + 10,000 DELETEs. For a single `DELETE ... WHERE`: `@Modifying @Query` ([part 5 of the ORM series](/en/posts/orm-va-jpa-phan-2)).
:::

:::tradeoff[`findById` vs `getReferenceById`]{level=mid}
| | `findById(id)` | `getReferenceById(id)` |
| --- | --- | --- |
| What it does | SELECTs right away, returns an `Optional` | Returns a **proxy** holding only the id, no SELECT |
| Use when | You need the data or a clean 404 | You only set an FK |
| Catch | Costs a SELECT | A wrong id surfaces late |
:::

::::deep[Derived queries, `@Repository` and the old names of `getReferenceById`]
- Derived queries: Spring Data parses names such as `findByStatus` into JPQL.
- You often hear you should add `@Repository`, but only hand-written DAO classes need it; Spring Data detects the interface and exception translation is already in place.
- The implementation is a proxy backed by `SimpleJpaRepository`: `save`, `findById`, `findAll`, `deleteById`, paging and sorting. Spring Data generates it at startup.
- `save()` calls `persist` when the entity counts as new (usually a `null` id).
- `deleteBy...` loads each entity so cascades and lifecycle callbacks still run; the method must run inside `@Transactional`. `@Modifying @Query` bypasses cascades and the persistence context.
- `findById` may also serve from the persistence context. Setting an FK: `course.setTeacher(teacherRepository.getReferenceById(teacherId))`. The late error is an `EntityNotFoundException` or an FK violation on INSERT.
- `getReferenceById` was formerly `getOne`/`getById`, now deprecated. The `EntityNotFoundException` fires when you touch a proxy field.
::::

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

The service holds business logic and `@Transactional`. Prefer **constructor injection** over `@Autowired` on a field: `final` fields, tests without Spring ([IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection)).

### 3.5. The layers: Controller, DTO, Service, Repository, Entity

The service sees both DTOs and entities, so map there while the transaction is open.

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
| Map in | Gain | Cost |
| --- | --- | --- |
| **Service** | Safe LAZY reads, `open-in-view` can be off | Returns API-shaped types (`CourseResponse`) |
| **Controller** | The service returns entities | Pre-fetch everything or enable open-in-view |

My default: services take and return DTOs; read-only screens query straight into DTO projections.
:::

::::deep[DTOs for several clients, and related posts]
| Component | Its job |
| --- | --- |
| **Controller** | Maps endpoints (`@GetMapping`...), validates, calls the service |
| **DTO** (Data Transfer Object) | Only the fields the use case needs; **sensitive fields stay hidden** |
| **Service** | Business logic, transactions, entity ↔ DTO |
| **Repository** / **Entity** | Queries data / a class mapped to a table |

- DTOs travel between Client, Controller and Service; entities between Service, Repository and the database.
- The controller receives HTTP requests, returns the response, holds no business logic. DTOs carry data between client and server and between controller and service; sensitive fields are passwords, internal states. The service calls repositories; repositories also change data; entities work with the ORM.
- Mapping in the service: no `LazyInitializationException`. Mapping in the controller: the service looks "cleaner", but LAZY associations are read after the transaction has closed; open-in-view holds a connection for the whole request.
- When one service serves several kinds of client, add an internal DTO layer or a mapper (MapStruct).
- Why not return entities directly (leaked `password`, JSON recursion on bidirectional relationships, LAZY proxy errors): real runs in [part 3 of the series](/en/posts/jpa-anh-xa-e-learning-va-json).
- The package layout of a complete project: [Designing REST APIs with Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot) (section 4.1).
::::

### 3.6. The connection pool: configuring HikariCP

Spring holds a connection **for the whole transaction**, so short transactions matter more than a big pool.

- A database runs only about as many things in parallel as it has CPU cores; extra connections just fight over CPU, locks and memory.
- The pool budget is for **the whole system**, divided by the number of instances.

:::pitfall[Calling a remote API inside `@Transactional` holds a connection and drains the pool]{level=senior}
A 2-second payment call inside `@Transactional` holds a connection for 2 seconds with no SQL running. With a pool of 10, the eleventh request waits, then fails with `SQLTransientConnectionException: ... Connection is not available, request timed out after 30000ms`. Fix: call **before or after** the transaction, and set timeouts on the HTTP client.
:::

::::deep[HikariCP settings, the sizing formula and the metrics to watch]
| Setting (`spring.datasource.hikari.*`) | Default | Meaning |
| --- | --- | --- |
| `maximum-pool-size` | 10 | Maximum number of connections, idle ones included |
| `minimum-idle` | same as `maximum-pool-size` | HikariCP recommends leaving it: a fixed-size pool |
| `connection-timeout` | 30000 ms | Wait longer than this for a connection and you get `SQLTransientConnectionException` |
| `max-lifetime` | 1800000 ms (30 min) | Retire and replace old connections; keep it a few minutes below any DB or proxy/firewall timeout |

HikariCP's starting formula: `connections = core_count * 2 + effective_spindle_count`. An 8-core database on SSDs wants roughly 16-20 connections for the whole system. 10 pods with a pool of 20 each is 200 connections to one database, more than MySQL's default `max_connections` of 151.

Before raising the pool size, look at `hikaricp.connections.pending` and `hikaricp.connections.acquire` (Micrometer via Actuator) to see whether requests are actually waiting for connections.

Spring borrows a connection when a transaction starts (or when a repository queries outside one) and returns it when it ends; "in parallel" includes slack for disk waits. With a pool of 10, ten concurrent slow API calls are enough to drain it. Spring grabs the connection as soon as the method is entered (to switch off autocommit), not at the first SQL statement.
::::

### 3.7. Managing the schema: Flyway instead of `ddl-auto`

Production: every schema change is a numbered SQL file, reviewed like code, applied once per environment; Hibernate only does `ddl-auto=validate`. Add `org.flywaydb:flyway-core` (plus `flyway-mysql` for MySQL); migrations run **before** `validate`.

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
| Option | Gain | Cost |
| --- | --- | --- |
| `ddl-auto=update` | No SQL to write | Never renames/drops columns, no history; prototypes only |
| Flyway | Plain SQL | Rollback = a new migration |
| Liquibase | Declarative rollback, many databases | More complex |
:::

:::pitfall[Editing a migration that has already run stops the app from starting]{level=mid}
Change `V1__create_courses.sql` after it ran: `Validate failed: Migrations have failed validation` (checksum mismatch), and the app stops. Add a new `V3__...` file; use `flyway repair` only when you know exactly why (say, you edited a comment).
:::

::::deep[ddl-auto and Flyway details]
- `ddl-auto` takes `none`, `validate`, `update`, `create`, `create-drop`. Spring Boot defaults to `create-drop` for embedded databases (H2) when there's no Flyway/Liquibase, and to `none` for real databases.
- Production uses versioned migrations (Flyway/Liquibase). Flyway records the history and each file's checksum in `flyway_schema_history`; Spring Boot runs migrations at startup.
- `ddl-auto=update` doesn't migrate data and lets environments drift; renaming a field adds a new column and strands the data in the old one; it also can't be reviewed.
- Flyway: plain SQL, readable at a glance; undo migrations are a paid feature. Liquibase: XML/YAML/SQL changelogs, more powerful, generates SQL for many databases.
- Applied migrations are immutable.
- A checksum is a fingerprint of the migration file's content.
::::

### 3.8. `equals` and `hashCode` on entities

Entities often live in `Set`s: `equals`/`hashCode` must hold before persist (null id), after persist and for proxies.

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

With an immutable natural key (ISBN, a business-assigned course code, an email that can't change), base both `equals` and `hashCode` on it.

::::deep[Why a constant `hashCode` is acceptable, and the proxy trap in `equals`]
Two transient entities (null ids) are equal only if they're the same object.

A constant `hashCode` means the object never lands in the "wrong" bucket once its id is assigned. The cost is that every entity of the class shares one bucket, so a huge `HashSet` degrades to a linear scan; acceptable because in-memory entity collections are usually small. Use `Course.class.hashCode()` rather than `getClass().hashCode()`, because a proxy's class differs from the entity class.

:::pitfall[Reading a Hibernate proxy's fields directly in `equals` always gives `null`]{level=senior}
For a lazy association, `course.getTeacher()` returns a **proxy** (a Hibernate-generated subclass) whose own fields are never populated; only method calls are forwarded to the real object. So `id.equals(other.id)` reads the proxy's `id` field, always `null`, and the comparison is wrong. Go through the getter `other.getId()` (Hibernate returns a proxy's id without a query), and check the type with `instanceof` instead of `getClass() != o.getClass()`.
:::
::::

## Exercises

All exercises across the ORM posts build on the **e-learning** pet project (a **hotel management** brief with Hotel, Room and Employee works too; the approach is identical). The full brief is in [Hands-on pet project](/en/posts/pet-project-thuc-hanh).

### Exercise 1: Create an entity for every table

**Task:** for each table in the pet project's database design, create a matching entity.

::::deep[Solution to Exercise 1: the entity list and the `Teacher` entity]
Following the E-Learning schema (rebuilt in full in [part 3 of the series](/en/posts/jpa-anh-xa-e-learning-va-json)), create `User`, `FullName`, `Admin`, `Teacher`, `Course`, `Chapter`, `Lesson`, `UserCourse`, `UserCourseLesson` and `Address`.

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

**Task:** create a repository interface for each entity.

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

**Task:** the endpoints defined in the REST post (which currently echo their input) must now read and write the real database. The hotel brief asks for the same thing: full CRUD for each main entity (hotels, rooms, staff...).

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

- [ ] Explain which layer JPA, Hibernate and Spring Data JPA each sit at.
- [ ] Know why `IDENTITY` loses batch inserts, and when to pick `SEQUENCE` or UUID v7.
- [ ] Explain why a bigger pool doesn't speed up the database.
- [ ] Know why an HTTP call inside `@Transactional` drains the pool.
- [ ] Know why production uses Flyway + `validate`, and what happens when you edit an applied migration.
- [ ] Write a safe `equals`/`hashCode` for an entity that only has a generated id.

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
