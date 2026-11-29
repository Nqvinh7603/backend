---
title: "How do JPA, Hibernate, JdbcTemplate and MyBatis differ? When do you pick each?"
level: junior
access: free
order: 110
subtopic: setup-mapping
tags: [orm, jdbc, hibernate]
posts: [orm-va-jpa]
related: [jpa-persistence-context-first-level-cache, spring-data-jpa-derived-query-jpql-modifying]
---

## Short answer

**JPA** (Jakarta Persistence) is a **specification**: annotations and interfaces such as `EntityManager`. **Hibernate** is **one implementation** of JPA, with extra features of its own. **JdbcTemplate** is a thin layer over JDBC: you write SQL, it handles connections and `ResultSet` mapping. **MyBatis** sits in between: hand-written SQL in XML/annotations, mapped onto objects. Use JPA for domain CRUD; JdbcTemplate/MyBatis when SQL is complex or you need control over each statement.

## 1. How do the four differ?

| Criterion | JPA/Hibernate | JdbcTemplate | MyBatis |
|---|---|---|---|
| Writing SQL | Generated, JPQL/Criteria | By hand | By hand, kept outside code |
| State | Persistence context, dirty checking, lazy loading | None | None (only a simple cache) |
| CRUD productivity | High | Low | Medium |
| SQL control | Low, surprising statements | Full | Full |

**Spring Data JPA** is the repository layer on top of JPA, with Hibernate still underneath. The same task, "find a user by email":

```java
// Plain JPA: write JPQL yourself through EntityManager
em.createQuery("select u from User u where u.email = :e", User.class).setParameter("e", email).getResultList();
// Spring Data JPA: just declare it, the implementation is generated at runtime
interface UserRepository extends JpaRepository<User, Long> { Optional<User> findByEmail(String email); }
```

## 2. What do you gain and lose with an ORM?

- **Gain**: it solves the "object-relational impedance mismatch": relations, inheritance, identity.
- **Lose**: the "magic": N+1, implicit flushes, `LazyInitializationException`.

Many teams use both: Spring Data JPA for **aggregate writes**, JdbcTemplate or jOOQ for **reports and heavy reads** (a light form of CQRS).

## 3. Why does an entity need a no-arg constructor and no `final`?

- **No-arg constructor** (at least `protected`): Hibernate creates the instance by reflection, then sets fields.
- **Not `final`**: Hibernate generates a subclass at runtime as the **lazy proxy**.

```java
@Entity
public class Order {
    protected Order() {}            // for Hibernate
    public Order(Customer c) { ... } // for your code
}
```

## Summary

- JPA is the spec, Hibernate the implementation, Spring Data JPA the repository layer.
- JdbcTemplate: hand-written SQL, no state.
- MyBatis: hand-written SQL, automatic mapping.
- ORM for aggregate writes; plain SQL for heavy reads.

## Follow-up questions

- **Is swapping Hibernate for another implementation easy?** In theory yes (EclipseLink); in practice few do, since Hibernate-specific features creep in.
- **How does jOOQ differ from MyBatis?** jOOQ builds type-safe SQL in Java, generated from the schema; MyBatis writes SQL as strings.
- **Seeing the SQL Hibernate generates?** Enable the `org.hibernate.SQL` logger or datasource-proxy.
- **Trap:** "With an ORM you don't need SQL." The opposite: you must be able to read Hibernate's SQL to use it safely.
