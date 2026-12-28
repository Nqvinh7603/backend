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

JPA is a specification, Hibernate is a library that implements it, and Spring Data JPA adds repositories on top. With JdbcTemplate and MyBatis you write the SQL yourself.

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

## 1. The layers `findByEmail` goes through

```java
interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);   // Spring Data builds the query
}
```

Spring Data JPA reads the method name, builds a query and calls the `EntityManager`. That is a JPA interface, so on its own it is only a promise. Hibernate does the real work behind it: it turns the query into SQL, sends it through JDBC and makes a `User` out of the row that comes back.

JdbcTemplate takes a shorter route. You hand it the SQL and a way to read each row, and it opens and closes the connection. MyBatis also takes hand-written SQL, kept in XML or annotations, and maps the columns to objects for you.

## 2. JPA for saving orders, hand-written SQL for reports

For creating, editing and deleting orders, pick Spring Data JPA. CRUD comes almost for free, and since Hibernate tracks entities, changing a field produces the UPDATE.

A revenue report with five joined tables and window functions is better written as SQL and run through JdbcTemplate, MyBatis or jOOQ. Forced into JPQL it is hard to write, and hard to tell what actually runs. Using both styles in one application is normal.

## 3. What Hibernate asks of an entity class

It creates objects through reflection, so it needs a no-arg constructor; `protected` is enough. It also generates subclasses as proxies for LAZY relations, so don't make the class `final`. This is why a `record` can't be an entity.

## Follow-up questions

- **Is swapping Hibernate for another library easy?** In theory you can move to EclipseLink; in practice few people do.
- **Where do you see the SQL Hibernate generates?** Set the `org.hibernate.SQL` logger to DEBUG.
- **Trap:** Treating the ORM as a reason to skip SQL means you won't notice when a loop fires 101 queries.
