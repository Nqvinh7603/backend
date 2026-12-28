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

By default, move the method to another bean. Self-injection, `AopContext` and AspectJ also work, but save them for code that is hard to split.

```mermaid
flowchart TD
  Q{"What needs the transaction?"} -->|"a separate unit of work"| B["Move to another bean"]
  Q -->|"part of a method"| T["TransactionTemplate"]
  Q -->|"can't split, legacy code"| S["@Lazy self-injection"]
  Q -->|"private methods, self-calls everywhere"| A["AspectJ weaving"]
```

**3 points to say:**

1. A separate bean is the default fix.
2. `TransactionTemplate` when only part of a method needs a transaction.
3. Write a test that checks the transaction is real.

## 1. Move the method to another bean so the call goes through the proxy

When `importFile()` calls `this.saveRows()`, the call goes straight to the original object and the `@Transactional` on `saveRows()` is ignored. Move `saveRows()` to its own bean, say `OrderWriter`, and the call goes through a proxy again. It costs one more class, and anyone can see where the transaction starts.

## 2. `TransactionTemplate` wraps only the database write

The partner API below takes 5 seconds. With `@Transactional` on the whole method, each import would hold a connection all that time. `TransactionTemplate` needs no proxy and opens the transaction only on the last line:

```java
public void importFile(Path file) {
    var rows = partnerClient.fetch(file);          // 5 seconds, outside the transaction
    tx.executeWithoutResult(status -> repo.saveAll(rows));
}
```

## 3. Self-injection, `AopContext` and AspectJ for code that's hard to split

Injecting the bean into itself with `@Lazy` is quick but hard to read. `AopContext.currentProxy()` needs `exposeProxy` turned on and ties the code to Spring AOP. AspectJ handles self-calls and `private` methods too, at the price of setting up weaving at build time or class-load time.

## 4. Check in a test that a transaction is open

Call this line from inside the method that needs the transaction:

```java
assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
```

Don't put `@Transactional` on that test itself, because the test's own transaction would make the check always pass. You can also turn on DEBUG logging for `org.springframework.transaction`.

## Follow-up questions

- **Do `@Async`, `@Cacheable`, `@Retryable` have the same issue?** Yes, they all go through a proxy; see [@Async pitfalls](https://steelreed.com/en/interview/concurrency/spring-async-pitfalls/).
- **Why does a self-call skip the proxy?** See [self-invocation and rollback rules](https://steelreed.com/en/interview/transactions/transactional-self-invocation-rollback-rules/).
- **Trap:** Changing the method from `private` to `public` and still calling it through `this`. The call still skips the proxy, so there is still no transaction.
