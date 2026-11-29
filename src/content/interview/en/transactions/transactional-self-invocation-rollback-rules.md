---
title: "What are the @Transactional pitfalls: self-invocation, checked exceptions, readOnly and timeout?"
level: mid
access: free
order: 410
subtopic: spring-transactional
tags: [spring, transactional, aop]
posts: [orm-va-jpa-phan-2, ioc-va-dependency-injection, spring-aop-proxy-advice-va-bean-post-processor]
related: [transactional-propagation-requires-new-nested, lost-update-write-skew-serializable, long-transaction-harm-idle-in-transaction]
---

## Short answer

`@Transactional` works through an **AOP proxy**, so calling a method of the same class (`this.save()`) **bypasses the proxy** and gets no transaction. By default Spring rolls back only on **`RuntimeException` and `Error`**; **checked exceptions still commit** unless you declare `rollbackFor = Exception.class`. `readOnly`, `timeout` and `isolation` only take effect where **the transaction actually starts**.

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

## Summary

- `this.method()` bypasses the proxy: no transaction.
- No transaction on `private` methods.
- Checked exceptions commit by default.
- readOnly/timeout/isolation only count where the transaction starts.

## Follow-up questions

- **`@Transactional` on a controller?** Possible but discouraged; put it in the service so transactions stay short with clear boundaries.
- **Calling HTTP/Kafka after saving?** Not inside the transaction; use `@TransactionalEventListener(phase = AFTER_COMMIT)` or an outbox.
- **Does the timeout stop a running Java loop?** No; it only applies to SQL statements.
- **Trap:** "Any exception means rollback." Checked exceptions commit by default.
