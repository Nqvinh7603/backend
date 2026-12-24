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

The pool **has no idle connection** and the thread waits past `connectionTimeout` (30 s by default). It's almost always connections **held too long**, not a small pool: long transactions, HTTP calls inside `@Transactional`, forgotten returns.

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

## 1. Why does holding long cause a jam?

Like a 10-space car park: if each car stays an hour, it serves only 10 cars an hour, no matter how many gates you add.

- 10 connections each held 1 second: only **10 requests/second** (Little's law).
- Watch `hikaricp.connections.usage` (hold time) and `pending` (waiting threads).

## 2. What is the most common cause?

```java
@Transactional
public void checkout(Order o) {
  repo.save(o);
  paymentClient.charge(o);   // holds the connection 800 ms without using it
}
```

Fix: make the outside call before or after, and open a short transaction only to write. Set `spring.jpa.open-in-view=false`, since it holds a connection for the whole request.

## 3. What else prevents it?

| Setting | Effect |
|---|---|
| `connectionTimeout` 1–3 s | fail fast instead of hanging threads |
| DB-side `statement_timeout` | one bad query can't hold forever |
| `leakDetectionThreshold` | logs where code forgot to return |

## Follow-up questions

- **Raise the pool to 100?** Only if threads are waiting and the DB has spare capacity; otherwise you push the jam onto the DB.
- **Why is 30 s too long?** An API should fail within 1–3 s; waiting 30 s drains the server's threads.
- **Trap:** "A pool timeout means the DB is down." Usually the DB is fine; the app is the one holding connections.
