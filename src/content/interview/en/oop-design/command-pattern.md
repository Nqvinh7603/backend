---
title: "What is the Command pattern? Where do you meet it in a Java backend?"
level: mid
access: pro
order: 550
subtopic: behavioral-patterns
tier: extended
tags: [command, behavioral-pattern, executor, queue]
posts: []
related: [executorservice-thread-pool-basics, kafka-dual-write-outbox, strategy-pattern-spring]
quiz:
  question: "The system must queue \"send email\" commands for a worker to run later, surviving restarts. Which approach is right?"
  options:
    - "Keep `Runnable` lambdas in an in-JVM `BlockingQueue`"
    - "Submit lambdas to an `ExecutorService` with a big enough pool"
    - "Store the command as data (type + parameters) in a DB or broker; workers read and run it"
    - "Call it directly in `@Async`, since Spring persists the command for you"
  answer: 2
  why: "An in-memory command (a lambda, a `Runnable`) is lost when the JVM dies. For a durable queue, log or retry, the command must be stored as serializable data, like a job table or a command message."
  wrong:
    - "A `BlockingQueue` lives in JVM memory, so a restart loses every waiting command."
    - "An `ExecutorService` queue is also in memory; a bigger pool does not make commands survive a restart."
    - "`@Async` only runs the method on another thread and persists nothing; if the JVM dies, the command is gone."
---

## Short answer

Command wraps a request in an object with an `execute()` method. The code that creates it doesn't need to know who runs it or when, so commands can be queued, retried or undone.

```mermaid
flowchart TD
  C["Client creates command"] --> Q["Queue / command log"]
  Q --> W["Invoker: executor, worker"]
  W -->|"execute()"| R["Receiver does the work"]
  W -->|"failure"| T["Retry or undo"]
```

**3 points to say:**

1. Creating a command is separate from running it.
2. You meet it in executors, job queues, command messages.
3. A durable queue needs commands stored as data.

## 1. A `Callable` sent to an `ExecutorService` is a command

The first line below doesn't build any report. It only wraps the call `build(month)` in the object `job`. The report is built when a pool thread picks up `job` and runs it, and the caller gets the result through the `Future`.

```java
Callable<Report> job = () -> reportService.build(month);   // command = object
Future<Report> f = executor.submit(job);                   // the executor runs it
```

## 2. A send-email command has to survive a restart

That lambda lives in memory and is gone when the JVM stops. For work you can't afford to lose, store the command as data, such as `{type: "SEND_EMAIL", orderId: 42}` in a job table or a Kafka topic, and let a worker read and run it.

Saving the order and saving the command should share one transaction, usually through an [outbox](https://steelreed.com/en/interview/messaging-kafka/kafka-dual-write-outbox/). A worker may run a command again after a failure, so the handler must be idempotent: running it twice gives the same result as once.

## 3. Undo with a stack, or with a compensating command

```java
interface Command { void execute(); void undo(); }
Deque<Command> history = new ArrayDeque<>();
void run(Command c) { c.execute(); history.push(c); }
void undoLast()    { history.pop().undo(); }
```

This suits an editor, where every change is in memory. A backend can't take back a charge that has gone through, so it runs a compensating command instead: a refund.

## Follow-up questions

- **How does Command differ from Strategy?** A Command describes the work to do and carries its data. A Strategy is one way of doing something, and can be swapped for another.
- **Command message vs event?** A command goes to one handler. An event reports something that has happened, and many parties can listen.
- **Trap:** If you send important emails with `@Async`, each restart can lose the ones still waiting, because its queue is in memory.
