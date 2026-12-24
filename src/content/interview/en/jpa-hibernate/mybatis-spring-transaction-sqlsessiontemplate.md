---
title: "How does MyBatis run inside Spring's @Transactional? What does SqlSessionTemplate do?"
level: mid
access: pro_only
order: 680
subtopic: mybatis
tags: [mybatis, transaction, spring, sqlsessiontemplate]
posts: [mybatis-co-ban-spring-boot]
related: [mybatis-mapper-interface-proxy, mybatis-first-second-level-cache]
quiz:
  question: "A `@Transactional` method calls `orderMapper.insert`, then `paymentMapper.insert` throws a `RuntimeException`. What happens to the order row?"
  options:
    - "It stays, because each mapper commits after every statement"
    - "It stays, because MyBatis does not understand Spring's `@Transactional`"
    - "It is rolled back, because both mappers share one connection and transaction"
    - "It is rolled back only when the second-level cache is on"
  answer: 2
  why: "`SqlSessionTemplate` takes the connection from Spring's current transaction, so every mapper in the method shares it. A runtime exception makes Spring roll back both statements."
  wrong:
    - "Inside `@Transactional`, Spring turns auto-commit off and commits once, when the method ends cleanly."
    - "MyBatis-Spring joins Spring's transaction: `SqlSessionTemplate` takes its connection from the current one."
    - "Rollback is done by the transaction on the connection; the second-level cache only affects repeated reads."
---

## Short answer

Mappers go through **`SqlSessionTemplate`**. With `@Transactional`, the template shares **one `SqlSession` and one connection** across the method; Spring commits or rolls back.

```mermaid
sequenceDiagram
  participant S as Service @Transactional
  participant T as SqlSessionTemplate
  participant DB
  S->>T: orderMapper.insert
  T->>DB: connection A: INSERT order
  S->>T: paymentMapper.insert
  T->>DB: connection A: INSERT payment
  S->>DB: Spring commits or rolls back
```

**3 points to say:**

1. Every mapper in one transaction shares the connection.
2. Without a transaction, each statement auto-commits.
3. By default only a `RuntimeException` triggers rollback.

## 1. What problem does SqlSessionTemplate solve?

A plain `SqlSession` is not safe to share across threads. The template is: on each call it picks the session bound to the current thread's transaction.

Like a bank counter: every customer gets their own ticket, even at the same counter.

## 2. What happens without `@Transactional`?

- Each SQL statement opens a new session and auto-commits when done.
- Two `insert`s in a row: the first is saved even if the second fails.
- The first-level cache does nothing between two calls.

## 3. Common traps?

| Situation | Result |
| --- | --- |
| Calling a `@Transactional` method in the same class | skips the proxy, no transaction |
| Throwing a checked exception | Spring commits unless `rollbackFor` is set |
| Calling `openSession()` on `SqlSessionFactory` yourself | Spring does not manage the session: you must flush and close it yourself |

## Follow-up questions

- **Share a transaction with JPA?** Yes, with the same `DataSource` and a `JpaTransactionManager`.
- **Check that the transaction runs?** Log `org.springframework.jdbc` at `DEBUG` (Spring Boot uses `JdbcTransactionManager`, in the `jdbc.support` package).
- **Trap:** "Mappers manage their own transactions." Spring does; a mapper only borrows the connection.
