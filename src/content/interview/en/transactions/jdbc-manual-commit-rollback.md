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

JDBC is **autocommit** by default: every SQL statement commits on its own. To group statements into one transaction, call `setAutoCommit(false)`, then **`commit()`** when done or **`rollback()`** on error, all on **the same connection**.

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

## 1. What does the code look like?

Like a bank teller: the transfer is stamped only after both entries are written.

```java
try (Connection con = dataSource.getConnection()) {
    con.setAutoCommit(false);
    try (PreparedStatement debit = con.prepareStatement("UPDATE account SET balance = balance - ? WHERE id = ? AND balance >= ?");
         PreparedStatement credit = con.prepareStatement("UPDATE account SET balance = balance + ? WHERE id = ?")) {
        debit.setBigDecimal(1, amount); debit.setLong(2, fromId); debit.setBigDecimal(3, amount);
        if (debit.executeUpdate() != 1) throw new InsufficientFundsException(fromId);
        credit.setBigDecimal(1, amount); credit.setLong(2, toId);
        credit.executeUpdate();
        con.commit();
    } catch (SQLException | RuntimeException e) {
        con.rollback();
        throw e;
    }
}
```

## 2. Common mistakes?

- **A new connection for the second statement**: two connections are two transactions; rolling back one can't undo the other.
- **`catch` and only log**: the transaction hangs until the connection closes, and the caller thinks it worked.
- **Not restoring autocommit**: a pool like HikariCP resets it when the connection is returned, but `DriverManager` does not.

## Follow-up questions

- **Where does Spring do this?** `@Transactional` opens, commits, rolls back and binds the connection to the thread for you.
- **Why check `executeUpdate() != 1`?** If `balance >= ?` doesn't match, zero rows change: not enough money, so abort.
- **Trap:** "Two statements in one Java method are one transaction." Without `setAutoCommit(false)`, each one has already committed.
