---
title: "When do you need a multi-document transaction in MongoDB, what does it cost, and how do you retry?"
level: senior
access: pro
order: 880
subtopic: mongodb
tags: [mongodb, nosql, transactions, spring-data]
posts: [chon-database-sql-nosql-newsql]
related: [mongodb-atomic-update-stock-decrement, mongodb-embed-vs-reference, acid-vs-base-cap-database]
quiz:
  question: "Inside a transaction, a wallet update fails with the label `TransientTransactionError` after a write conflict. What do you do?"
  options:
    - "Run the whole transaction again from the start"
    - "Send only the commit again"
    - "Run the failed update again, then commit"
    - "Raise `transactionLifetimeLimitSeconds` so the transaction waits longer"
  answer: 0
  why: "`TransientTransactionError` means the transaction as a whole can be retried. The write conflict aborted it, so you start again from the first statement."
  wrong:
    - "Retrying the commit is for `UnknownTransactionCommitResult`, when you do not know if the commit went through."
    - "The transaction was aborted. There is nothing left to continue or commit."
    - "It aborted on a write conflict, not because it ran out of time."
---

## Short answer

You need one when a single action changes **several documents** and they must all succeed or all fail, like moving money between two wallets. A write to **one document** is already atomic, so design the schema first.

| Case | Transaction needed? |
|---|---|
| Change an order and its embedded line items | No, one document |
| Decrease stock of one product | No, one update |
| Debit wallet A, credit wallet B | Yes |

**3 points to say:**

1. One document is already atomic.
2. A transaction costs more and lives under 60 seconds.
3. On a transient error, retry the whole transaction.

## 1. How do you turn it on in Spring?

Transactions need a replica set or a sharded cluster. Spring keeps them off until a `MongoTransactionManager` bean exists. After that `@Transactional` works.

```java
@Bean
MongoTransactionManager txManager(MongoDatabaseFactory factory) {
  return new MongoTransactionManager(factory);
}

@Transactional
public void transfer(String from, String to, long amount) {
  wallets.debit(from, amount);
  wallets.credit(to, amount);
}
```

## 2. What does it cost?

More than a single-document write. By default a transaction lives under 60 seconds (`transactionLifetimeLimitSeconds`), so keep it short and call no outside API inside it.

A write outside the transaction that touches a document the transaction already changed has to wait. The other way round, if the document was changed outside first and the transaction then changes it, the transaction aborts with a write conflict.

## 3. How do you retry?

Look at the error label. `TransientTransactionError`: run the whole transaction again. `UnknownTransactionCommitResult`: send the commit again. The driver's callback API, `withTransaction`, already retries both.

## Follow-up questions

- **How do you avoid transactions?** Embed data that changes together in one document.
- **Can a retry write twice?** An aborted transaction writes nothing. Outside work such as sending an email goes after the commit.
- **Trap:** "MongoDB has transactions now, so model it like SQL." Many small collections tied together by transactions are costly. Transactions do not replace schema design.
