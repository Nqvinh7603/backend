---
title: "What are the @Transactional pitfalls: self-invocation, checked exceptions, readOnly and timeout?"
level: mid
access: free
order: 410
subtopic: spring-transactional
tags: [spring, transactional, aop]
posts: [orm-va-jpa-phan-2, ioc-va-dependency-injection, spring-aop-proxy-advice-va-bean-post-processor]
related: [transactional-propagation-requires-new-nested, lost-update-write-skew-serializable, long-transaction-harm-idle-in-transaction]
quiz:
  question: "Default settings: a `@Transactional` method writes 2 rows, then throws an `IOException` (a checked exception). What happens to those rows?"
  options:
    - "Rolled back, because every exception triggers rollback"
    - "Committed, because by default only `RuntimeException` and `Error` roll back"
    - "Rolled back, but only if the method is `public`"
    - "The transaction hangs until its timeout, then rolls back"
  answer: 1
  why: "By default Spring rolls back only on unchecked exceptions (`RuntimeException`, `Error`); a checked exception still commits unless you declare `rollbackFor = Exception.class`."
  wrong:
    - "By default only `RuntimeException` and `Error` roll back. `IOException` is neither."
    - "`public` affects whether the proxy can intercept the method, not the rollback rule."
    - "Spring ends the transaction as soon as the exception leaves the method; it does not wait for a timeout."
---

## Short answer

`@Transactional` works through a **proxy** (a wrapper around the bean), so calling a method in the same class (`this.save()`) **bypasses the proxy** and gets no transaction. By default it rolls back only on **`RuntimeException` and `Error`**: checked exceptions **still commit**.

```mermaid
flowchart TD
  C["Another bean calls place"] --> P["Proxy opens transaction"]
  P --> M["Method runs"]
  M -->|"RuntimeException, Error"| RB["Rollback"]
  M -->|"done, or checked exception"| CM["Commit"]
  S["this.place in class"] -->|"skips proxy"| N["No transaction"]
```


**3 points to say:**

1. `this.method()` gets no transaction.
2. Checked exceptions commit by default.
3. `timeout` doesn't stop running Java code.

## 1. What does self-invocation look like?

Like walking straight into the manager's office past reception: reception (the proxy) never knows, so nothing is logged.

```java
@Service class OrderService {
    public void placeAll(List<Order> orders) { orders.forEach(this::place); } // no transaction
    @Transactional public void place(Order o) { ... }
}
```

Fix: **move it to another bean** or use `TransactionTemplate`. `private` methods are skipped too.

## 2. What are the rollback rules?

- **RuntimeException, Error**: roll back.
- **Checked exception** (like `IOException`): commits, unless `rollbackFor = Exception.class`. App-wide (Spring 6.2+): `@EnableTransactionManagement(rollbackOn = ALL_EXCEPTIONS)`.
- **Catching and swallowing the exception**: no rollback.

## 3. What do readOnly and timeout do?

- **`readOnly = true`**: Hibernate skips change checks; it does **not** route to a replica by itself, you configure that.
- **`timeout`**: applies only to SQL statements, it **doesn't stop** a Java loop.
- Both only take effect where **the transaction starts**.

## Follow-up questions

- **Can I put `@Transactional` on a controller?** You can, but don't; put it on the service for a clear boundary.
- **Calling Kafka/HTTP after saving?** `@TransactionalEventListener(phase = AFTER_COMMIT)` if losing it is acceptable; otherwise an outbox.
- **Trap:** "Any exception means rollback." Checked exceptions commit by default.
