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

Mappers go through `SqlSessionTemplate`. With `@Transactional`, the whole method shares one `SqlSession` and one connection, and Spring takes care of commit or rollback.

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
3. By default a `RuntimeException` or an `Error` triggers rollback.

## 1. `SqlSessionTemplate` picks the current transaction's session

`orderMapper` is a singleton, but a plain MyBatis `SqlSession` is not safe to share across threads. `SqlSessionTemplate` solves this: on every mapper call it finds the session bound to the current thread's transaction and runs the SQL there.

That is why `orderMapper.insert` and `paymentMapper.insert` in the same method both use connection A. If the second one throws a `RuntimeException`, Spring rolls back connection A and the order row goes with it.

## 2. Without `@Transactional`, each statement commits on its own

Now each mapper call opens its own session and commits as soon as it finishes. `INSERT order` is already in the DB when `INSERT payment` fails, and there is nothing left to roll back. The first-level cache does nothing between the two calls either, since each one gets a new session.

## 3. Why `@Transactional` sometimes does not roll back

The most common cause is calling `this.save()` from another method in the same class. The call skips Spring's proxy, so no transaction was ever opened. Move that method to another bean.

Next comes the checked exception. Throw an `IOException` and Spring still commits, unless you declare `rollbackFor = Exception.class`.

And if you call `sqlSessionFactory.openSession()` yourself, Spring does not manage that session. You have to flush and close it, so in a Spring app just inject the mapper.

## Follow-up questions

- **Share a transaction with JPA?** Yes, with the same `DataSource` and a `JpaTransactionManager`.
- **Check that the transaction runs?** Log `org.springframework.jdbc` at `DEBUG` (Spring Boot uses `JdbcTransactionManager`, in the `jdbc.support` package).
- **Trap:** Catching the exception inside the method and only logging it. Spring sees no error and commits, leaving an order with no payment.
