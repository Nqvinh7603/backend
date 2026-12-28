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

You need one when a single action changes several documents and they must all succeed or all fail, like moving money between two wallets. A write to one document is already atomic, so look at the schema first.

| Case | Transaction needed? |
|---|---|
| Change an order and its embedded line items | No, one document |
| Decrease stock of one product | No, one update |
| Debit wallet A, credit wallet B | Yes |

**3 points to say:**

1. One document is already atomic.
2. A transaction costs more and lives under 60 seconds.
3. On a transient error, retry the whole transaction.

## 1. Moving money between two wallets in a transaction

If the app dies between the two updates, wallet A has lost the money and wallet B never got it. Two wallets are two documents, so wrap them in a transaction:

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

Without the bean at the top, Spring opens no MongoDB transaction. MongoDB itself must run as a replica set or a sharded cluster.

## 2. Write conflicts and transaction lifetime

Once the transaction has changed wallet A, an outside write to wallet A has to wait. If the outside write came first and the transaction touches the wallet afterwards, the transaction aborts with a write conflict.

The longer a transaction stays open, the more often this happens, so keep it short and call no outside API inside it. By default it may only live under 60 seconds (`transactionLifetimeLimitSeconds`). Even when all goes well, it costs more than a single-document write.

## 3. Retrying a transaction by its error label

On `TransientTransactionError`, run the whole transaction again from the first statement, because the last attempt was aborted. On `UnknownTransactionCommitResult`, send only the commit again, since you don't know whether it went through.

The driver's `withTransaction` already retries both. `@Transactional` does not, so you have to call the method again from outside.

## Follow-up questions

- **How do you avoid transactions?** Embed data that changes together in one document.
- **Can a retry write twice?** An aborted transaction writes nothing. Outside work such as sending an email goes after the commit.
- **Trap:** Splitting data into tables as in SQL and tying it back together with transactions. Every action then touches several documents, which costs more and invites write conflicts.
