---
title: "What does \"Connection is not available, request timed out after 30000ms\" mean, and how do you fix it?"
level: mid
access: pro_only
order: 620
subtopic: connection-pool
tags: [connection-pool, hikaricp, troubleshooting]
posts: [connection-pool-hikaricp]
related: [connection-pool-why-hikaricp, hikaricp-pool-sizing]
quiz:
  question: "HikariCP reports `Connection is not available, request timed out after 30000ms`. What is the most common cause?"
  options:
    - "Connections are held too long: long transactions, HTTP calls in `@Transactional`, leaks"
    - "The pool is too small; raising `maximumPoolSize` to a few hundred fixes it"
    - "The database rejects logins with a wrong password and retries for 30 seconds"
    - "`connectionTimeout` is too short, so raise it to a few minutes to be safe"
  answer: 0
  why: "By Little's Law, hold time decides throughput, so an exhausted pool almost always means connections are held too long. A bigger pool just pushes load onto the DB and hides the bug; a longer `connectionTimeout` only makes threads hang longer."
  wrong:
    - "A small pool is rarely the root cause. A few hundred connections just push load onto the DB and hide the code holding them."
    - "A wrong password shows up as an authentication error as soon as the pool starts; it is not the usual cause of this error."
    - "Waiting longer does not free any connection. Threads just hang longer and still time out."
---

## Short answer

The pool has no idle connection and the thread has waited past `connectionTimeout`, 30 seconds by default. The usual cause is connections held too long: long transactions, HTTP calls inside `@Transactional`, or code that forgets to return them.

```mermaid
flowchart TD
  H["Connections held long<br/>long tx, leak"] --> P["Pool drained<br/>active = max, idle = 0"]
  R["New request"] --> P
  P --> W["Wait connectionTimeout<br/>30 seconds default"]
  W --> X["Timeout error,<br/>waiting grows"]
```

**3 points to say:**

1. Hold time decides throughput.
2. No network calls inside `@Transactional`.
3. Short timeouts to fail fast.

## 1. The HikariCP log line shows an exhausted pool

Recent HikariCP versions print the pool state right after the error message, in the form `total=10, active=10, idle=0, waiting=25`. That reads as: all 10 connections are in use and 25 threads are queuing.

Next, find out how long they are held, using the `hikaricp.connections.usage` metric. The number of waiting threads is in `hikaricp.connections.pending`.

## 2. A payment call inside `@Transactional` holds the connection for 800 ms

```java
@Transactional
public void checkout(Order o) {
  repo.save(o);
  paymentClient.charge(o);   // holds the connection 800 ms without using it
}
```

With ten connections, each busy for at least 0.8 seconds, the pool serves at most 10 / 0.8 = 12.5 requests per second (Little's law). If customers arrive faster than that the queue keeps growing, even though the DB has almost nothing to do.

The fix is to split it into three steps: save the order as pending and commit, call the payment gateway, then open a second short transaction to record the result.

`spring.jpa.open-in-view` is on by default, so a connection can be held from the first SQL statement to the end of the request. Set it to `false` for an API.

## 3. Three settings that limit how long connections are held

| Setting | Effect |
|---|---|
| `connectionTimeout` 1–3 s | fail fast instead of hanging threads |
| `statement_timeout` in PostgreSQL | cancels queries that run too long |
| `leakDetectionThreshold` | logs code holding a connection past the threshold |

## Follow-up questions

- **Should you raise the pool to 100?** Only if threads are waiting, hold time is already short and the DB has capacity to spare. Otherwise the load just moves to the DB.
- **Why is 30 seconds too long?** The user left long ago, but the thread is still taken and the server runs out of threads too.
- **Trap:** Restarting the DB when you see this error is looking in the wrong place. The DB is usually healthy, and a few minutes later the app drains the pool again.
