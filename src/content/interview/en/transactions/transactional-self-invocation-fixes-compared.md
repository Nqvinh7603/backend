---
title: "You know self-invocation drops @Transactional. What are the ways to fix it, and which do you pick?"
level: mid
access: pro
order: 420
subtopic: spring-transactional
tier: extended
tags: [transactional, self-invocation, spring-aop, proxy, transactiontemplate]
posts: []
related: [transactional-self-invocation-rollback-rules, spring-jdk-dynamic-proxy-vs-cglib, spring-async-pitfalls]
quiz:
  question: "`importFile()` calls an external API for 5 seconds, then writes to the DB. You want a transaction only around the write. What is the cleanest way?"
  options:
    - "Put `@Transactional` on `importFile()`"
    - "Move the write into a `private` method annotated `@Transactional`"
    - "Wrap the write in `TransactionTemplate.executeWithoutResult(...)`"
    - "Enable `exposeProxy` and call `AopContext.currentProxy()`"
  answer: 2
  why: "`TransactionTemplate` opens a transaction around exactly the code that needs it, with no proxy involved. Annotating the whole method holds a connection during the 5-second API call; a private method never goes through the proxy, so the annotation does nothing."
  wrong:
    - "The transaction would then cover the 5-second API call, holding a connection the whole time."
    - "A call inside the same class bypasses the proxy, and a `private` method cannot be proxied anyway, so the annotation is ignored."
    - "It works, but it is not the tidiest: it needs extra config, a `public` write method, and ties the code to Spring AOP."
---

## Short answer

The default fix: **move the method to another bean**. Need a transaction around **part** of a method: use **`TransactionTemplate`**. Self-injection, `AopContext` or AspectJ work, but use them only with a reason.

```mermaid
flowchart TD
  Q{"What needs the transaction?"} -->|"a separate unit of work"| B["Move to another bean"]
  Q -->|"part of a method"| T["TransactionTemplate"]
  Q -->|"can't split, legacy code"| S["@Lazy self-injection"]
  Q -->|"private methods, self-calls everywhere"| A["AspectJ weaving"]
```

**3 points to say:**

1. A separate bean is the cleanest fix.
2. `TransactionTemplate` gives a small, explicit boundary.
3. Write a test that checks the transaction is real.

## 1. Comparing the options

Like getting past the front desk (the proxy): either use the front door, or have the desk walk you in.

| Option | Pros | Cons |
|---|---|---|
| Separate bean (`OrderWriter`) | clear, easy to test | one more class |
| `TransactionTemplate` | boundary around exactly what needs it | more code than an annotation |
| `@Lazy` self-injection | quick fix | hard to read, close to a cycle |
| `AopContext.currentProxy()` | no restructuring | ties code to Spring AOP |
| AspectJ mode | works for self-calls and private methods | needs build-time or load-time weaving |

## 2. What TransactionTemplate looks like

```java
public void importFile(Path file) {
    var rows = partnerClient.fetch(file);          // 5 seconds, outside the transaction
    tx.executeWithoutResult(status -> repo.saveAll(rows));
}
```

## 3. How do you check a transaction is active?

```java
assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
```

Put it inside the method under test, or turn on DEBUG logging for `org.springframework.transaction`.

## Follow-up questions

- **Do `@Async`, `@Cacheable`, `@Retryable` have the same issue?** Yes, they all go through a proxy; see [@Async pitfalls](https://steelreed.com/en/interview/concurrency/spring-async-pitfalls/).
- **Why does a self-call skip the proxy?** See [self-invocation and rollback rules](https://steelreed.com/en/interview/transactions/transactional-self-invocation-rollback-rules/).
- **Trap:** "Make the method `public` and it works." A public method called through `this` still skips the proxy.
