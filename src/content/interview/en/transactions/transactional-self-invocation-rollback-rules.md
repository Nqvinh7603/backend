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

`@Transactional` works through a proxy (a wrapper around the bean), so calling a method in the same class opens no transaction. By default only `RuntimeException` and `Error` cause a rollback.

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

## 1. `this::place` skips the proxy, so there is no transaction

`place` writes the order and then its lines. The second step fails and the order should roll back, yet it is still in the database:

```java
@Service class OrderService {
    public void placeAll(List<Order> orders) { orders.forEach(this::place); } // no transaction
    @Transactional public void place(Order o) { ... }
}
```

The proxy opens the transaction, and `this` is the real object behind it. Move `place` to another bean, or wrap the code in a `TransactionTemplate`. `private` methods are skipped as well, because the proxy can't intercept them.

## 2. `IOException` still commits unless you declare `rollbackFor`

A method saves an order, then throws an `IOException` while exporting the invoice file. That is a checked exception, so Spring commits: the user sees an error but the order is saved. Declare `rollbackFor = Exception.class`, or since Spring 6.2 change it for the whole app with `@EnableTransactionManagement(rollbackOn = ALL_EXCEPTIONS)`.

If the method catches the exception itself and only logs it, the proxy sees no error and commits too.

## 3. `timeout` and `readOnly` only count where the transaction starts

Set `timeout = 5`, run a Java loop for 8 seconds, and the loop still finishes. The limit applies to SQL, so it is the next statement that fails. `readOnly = true` makes Hibernate skip change checks but doesn't switch to a replica. When a method joins an existing transaction, its own values for these two are ignored.

## Follow-up questions

- **Can I put `@Transactional` on a controller?** You can, but don't; the transaction then lasts longer than the writes need. Put it on the service.
- **Calling Kafka/HTTP after saving?** `@TransactionalEventListener(phase = AFTER_COMMIT)` if losing it is acceptable; otherwise an outbox.
- **Trap:** An exception in the log doesn't mean the data was rolled back. Checked exceptions commit by default, so a retry can create a second order.
