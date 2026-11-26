---
title: "What are the @Transactional pitfalls: self-invocation, checked exceptions, readOnly and timeout?"
level: mid
access: free
order: 140
tags: [spring, transactional, aop]
posts: [orm-va-jpa-phan-2, ioc-va-dependency-injection, spring-aop-proxy-advice-va-bean-post-processor]
related: [transactional-propagation-requires-new-nested, lost-update-write-skew-serializable, long-transaction-harm-idle-in-transaction]
---

## Short answer

`@Transactional` works through an AOP proxy, so calling a method in the same class (`this.save()`) goes straight to the real object, bypassing the proxy — no transaction. By default Spring only rolls back on `RuntimeException` and `Error`; checked exceptions still commit unless you declare `rollbackFor = Exception.class`. `readOnly`, `timeout` and `isolation` are hints to the transaction manager and driver, effective only when the transaction actually starts at that method.

## Deep dive

```java
@Service class OrderService {
    public void placeAll(List<Order> orders) {
        orders.forEach(this::place);      // self-invocation: NO transaction
    }
    @Transactional public void place(Order o) { ... }
}
```

Fixes: move the method to another bean (cleanest), inject the bean into itself via a `@Lazy` self-reference, or use `TransactionTemplate`. Also because of proxies, `@Transactional` on `private` or `final` methods is ignored (Spring 6 supports `protected`/package-private with CGLIB, but never `private`).

Rollback rules: the convention comes from EJB, where checked exceptions are treated as "recoverable" business outcomes. Swallowing an exception in a `try/catch` inside the method also means no rollback. To roll back manually: `TransactionAspectSupport.currentTransactionStatus().setRollbackOnly()`.

Attributes:

- `readOnly = true`: Hibernate turns off dirty checking/flush, the driver may mark the connection read-only, and you can route to a replica via `AbstractRoutingDataSource`.
- `timeout`: max seconds; Spring applies it to queries via `Statement.setQueryTimeout` and checks it before each statement — it doesn't interrupt running Java code.
- `isolation`: only applies when a new transaction starts; `Isolation.DEFAULT` uses the database default. When joining an existing transaction, the setting is ignored.

## Tips & follow-ups

- Follow-up: is `@Transactional` on a controller OK? It works but avoid it; put it on services to keep transactions short and boundaries clear.
- Senior angle: no HTTP/Kafka calls inside transactions; use `@TransactionalEventListener(phase = AFTER_COMMIT)` or an outbox.
- **Common misconception:** any exception rolls back. Checked exceptions commit by default.
