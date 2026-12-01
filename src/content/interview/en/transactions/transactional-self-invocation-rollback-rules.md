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
---

## Short answer

`@Transactional` works through an **AOP proxy**, so calling a method in the same class (`this.save()`) **skips the proxy** and gets no transaction. By default it only rolls back on **`RuntimeException` and `Error`**: **checked exceptions still commit**.

```mermaid
flowchart TD
  C["Another bean calls place"] --> P["Proxy opens transaction"]
  P --> M["Method runs"]
  M -->|"RuntimeException, Error"| RB["Rollback"]
  M -->|"done, or checked exception"| CM["Commit"]
  S["this.place in class"] -->|"skips proxy"| N["No transaction"]
```

**3 points to say:**

1. Calling **`this.method()`** skips the proxy, so **there is no transaction**; `private`/`final` methods are skipped too; fix by **moving it to another bean** or using `TransactionTemplate`.
2. **Checked exceptions still commit** unless you declare `rollbackFor = Exception.class`; swallowing the exception in a try/catch inside means **no rollback**.
3. **`readOnly`, `timeout`, `isolation`** only apply where **the transaction starts**; `timeout` does not interrupt running Java code.

## 1. What does self-invocation look like?

```java
@Service class OrderService {
    public void placeAll(List<Order> orders) {
        orders.forEach(this::place);      // internal call: NO transaction
    }
    @Transactional public void place(Order o) { ... }
}
```

**Fix**: move the method to another bean (cleanest), inject the bean into itself via a `@Lazy` self-reference, or use `TransactionTemplate`. Also because of the proxy, `@Transactional` on **`private`** or `final` methods is ignored (since Spring 6, CGLIB supports `protected`/package-private).

## 2. What are the rollback rules?

- **RuntimeException, Error**: roll back.
- **Checked exceptions**: commit (an EJB convention: treated as recoverable business outcomes).
- **Swallowing the exception** with try/catch inside: no rollback.
- **Manual rollback**: `TransactionAspectSupport.currentTransactionStatus().setRollbackOnly()`.

## 3. What do readOnly, timeout and isolation do?

- **`readOnly = true`**: Hibernate skips dirty checking/flush, the driver may set the connection read-only, and you can route to a replica with `AbstractRoutingDataSource`.
- **`timeout`**: maximum seconds; applied to queries via `Statement.setQueryTimeout` and checked before each statement; it **doesn't interrupt running Java code**.
- **`isolation`**: only applies when a new transaction starts; `DEFAULT` uses the DB's default. Joining an existing transaction ignores it.

## 4. What steps does a `@Transactional` call go through?

1. The call hits the **proxy**; the proxy asks the `PlatformTransactionManager` to open a transaction (or join the current one, depending on propagation).
2. The connection is **bound to the current thread**, so every repository in the method shares it.
3. The method returns: **commit**. It throws a rollback-eligible exception: **rollback**. Then the connection goes back to the pool.

That's why it sits in the service layer: "save the order, decrease stock, write history" succeed together or not at all.

## Follow-up questions

- **`@Transactional` on a controller?** Possible but discouraged; put it in the service so transactions stay short with clear boundaries.
- **Calling HTTP/Kafka after saving?** Not inside the transaction; use `@TransactionalEventListener(phase = AFTER_COMMIT)` or an outbox.
- **Does the timeout stop a running Java loop?** No; it only applies to SQL statements.
- **Trap:** "Any exception means rollback." Checked exceptions commit by default.
