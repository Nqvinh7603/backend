---
title: "With plain JDBC, how do you make the two UPDATEs of a money transfer succeed or fail together?"
level: junior
access: pro
order: 120
subtopic: acid-isolation
tier: extended
tags: [jdbc, transaction, commit, rollback, preparedstatement]
posts: [connection-pool-hikaricp, transaction-isolation-locking]
related: [acid-transaction-properties, sql-injection-prevention-java, transactional-self-invocation-rollback-rules]
quiz:
  question: "JDBC code runs two `executeUpdate()` calls to debit and credit, with autocommit still on. The second one fails. What happens?"
  options:
    - "Both statements roll back because they are in the same Java method"
    - "The first one is already committed: money left one account and never arrived"
    - "The database waits until the connection closes to decide"
    - "The JDBC driver retries the second statement until it succeeds"
  answer: 1
  why: "With autocommit on, each statement is its own transaction and commits as soon as it runs. To group them, call `setAutoCommit(false)`, then `commit()` or `rollback()` on the same connection."
  wrong:
    - "The database knows nothing about Java methods. With autocommit on, each statement is its own transaction."
    - "Nothing is left pending: autocommit commits each statement as soon as it finishes."
    - "The JDBC driver does not retry. It throws an `SQLException` for the code to handle."
---

## Short answer

By default JDBC commits each SQL statement as soon as it finishes. To group two of them, turn autocommit off, call `commit()` once both are done, and `rollback()` on any error.

```mermaid
flowchart TD
  A["setAutoCommit(false)"] --> B["UPDATE debit"]
  B --> C["UPDATE credit"]
  C -->|"ok"| D["commit()"]
  B -->|"error"| E["rollback()"]
  C -->|"error"| E
```

**3 points to say:**

1. One transaction means one connection.
2. On error, roll back and rethrow.
3. Parameters go through `PreparedStatement`.

## 1. Turn autocommit off so both UPDATEs share a transaction

With autocommit on, the debit commits right away. If the credit then fails, the sender has lost the money, the receiver has nothing, and `rollback()` can't bring it back. So it has to be off before the first statement:

```java
try (Connection con = dataSource.getConnection()) {
    con.setAutoCommit(false);
    try (PreparedStatement debit = con.prepareStatement("UPDATE account SET balance = balance - ? WHERE id = ? AND balance >= ?");
         PreparedStatement credit = con.prepareStatement("UPDATE account SET balance = balance + ? WHERE id = ?")) {
        debit.setBigDecimal(1, amount); debit.setLong(2, fromId); debit.setBigDecimal(3, amount);
        if (debit.executeUpdate() != 1) throw new InsufficientFundsException(fromId);
        credit.setBigDecimal(1, amount); credit.setLong(2, toId);
        if (credit.executeUpdate() != 1) throw new IllegalStateException("No such account " + toId);
        con.commit();
    } catch (SQLException | RuntimeException e) {
        con.rollback();
        throw e;
    }
}
```

Remember to check the row count `executeUpdate()` returns. With too little money or a wrong receiving account, SQL raises no error; it just changes 0 rows.

## 2. Three mistakes that break a JDBC transaction

- Opening a new connection for the second statement. Two connections are two transactions, and rolling back one doesn't undo the other.
- Catching the exception and only logging it. The transaction stays open and holds its locks until the connection closes, while the caller believes the transfer worked.
- Reusing a connection without turning autocommit back on. HikariCP resets it on return to the pool; with `DriverManager` you do it yourself.

## Follow-up questions

- **Where does Spring do this?** `@Transactional` handles begin, commit and rollback, and binds the connection to the current thread.
- **Why does the debit include `balance >= ?`?** So the database checks and subtracts in one statement, with no gap for anyone to slip into.
- **Trap:** Putting two SQL statements in one Java method doesn't make them one transaction. Forget `setAutoCommit(false)` and each still commits on its own.
