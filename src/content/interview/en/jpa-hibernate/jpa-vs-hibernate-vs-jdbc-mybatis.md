---
title: "How do JPA, Hibernate, JdbcTemplate and MyBatis differ? When do you pick each?"
level: junior
access: free
order: 110
subtopic: setup-mapping
tags: [orm, jdbc, hibernate]
posts: [mybatis-co-ban-spring-boot, orm-va-jpa]
related: [jpa-persistence-context-first-level-cache, spring-data-jpa-derived-query-jpql-modifying]
quiz:
  question: "Which statement correctly describes how JPA, Hibernate, and Spring Data JPA relate?"
  options:
    - "Hibernate is the spec, and JPA is its implementation"
    - "Spring Data JPA is an alternative implementation to Hibernate"
    - "JPA is the spec, Hibernate implements it, Spring Data JPA adds repositories"
    - "JPA and Hibernate are two names for the same library"
  answer: 2
  why: "JPA is just an API and annotations, Hibernate is the implementation that runs, and Spring Data JPA builds repositories on top of JPA. Spring Data does not replace Hibernate; it still needs a JPA provider."
  wrong:
    - "It is the other way round: JPA is the spec (API and annotations), and Hibernate is the library implementing it."
    - "Spring Data JPA runs no SQL by itself; it builds repositories on a JPA provider, usually Hibernate itself."
    - "JPA is only a set of interfaces and annotations. Hibernate is one implementation among several, such as EclipseLink."
---

## Short answer

**JPA** is a **specification** (annotations, `EntityManager`), **Hibernate** is **a library that implements it**, and **Spring Data JPA** adds repositories on top. **JdbcTemplate** and **MyBatis** let you write the SQL yourself.

```mermaid
flowchart TD
  R["Spring Data JPA"] --> J["JPA: specification"]
  J --> H["Hibernate: implementation"]
  H --> D["JDBC"]
  T["JdbcTemplate, MyBatis<br/>hand-written SQL"] --> D
```

**3 points to say:**

1. JPA is the spec, Hibernate the implementation.
2. JdbcTemplate and MyBatis give full control over SQL.
3. With an ORM you still must read the SQL it generates.

## 1. How do the four differ?

Like the highway code (JPA) and a car maker that follows it (Hibernate); JdbcTemplate is driving a manual car yourself.

| | JPA/Hibernate | JdbcTemplate | MyBatis |
|---|---|---|---|
| Writing SQL | generated | by hand | by hand, kept out of code |
| Change tracking | yes | no | no |
| CRUD speed | high | low | medium |
| SQL control | low | full | full |

## 2. Which do you pick?

- Domain CRUD and writes: Spring Data JPA.
- Reports and heavy reads: JdbcTemplate, MyBatis or jOOQ.
- Many teams use both in one application.

```java
interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);   // Spring Data builds the query
}
```

## 3. Why do entities need a no-arg constructor and no `final`?

Hibernate creates objects through reflection (it needs a no-arg constructor) and generates subclasses as lazy proxies (so the class cannot be `final`).

## Follow-up questions

- **Is swapping Hibernate for another library easy?** In theory yes (EclipseLink); in practice almost nobody does.
- **How do you see the SQL Hibernate generates?** Log `org.hibernate.SQL`.
- **Trap:** "With an ORM you do not need SQL." The opposite: you must read the SQL to use it safely.
