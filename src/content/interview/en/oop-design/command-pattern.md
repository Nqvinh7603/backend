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

**Command** turns **a request into an object** (`execute()`), separating **who creates it** from **who runs it**. Once it is an object you can **queue, retry, delay or undo** it.

```mermaid
flowchart TD
  C["Client creates command"] --> Q["Queue / command log"]
  Q --> W["Invoker: executor, worker"]
  W -->|"execute()"| R["Receiver does the work"]
  W -->|"failure"| T["Retry or undo"]
```

**3 points to say:**

1. Who creates, who runs and when are separated.
2. You meet it in executors, job queues, command messages.
3. A durable queue needs commands stored as data.

## 1. What does Command look like in Java?

Like an order ticket in a restaurant: the customer writes it, tickets queue up, the kitchen cooks from them; the customer doesn't care who cooks.

```java
Callable<Report> job = () -> reportService.build(month);   // command = object
Future<Report> f = executor.submit(job);                   // the executor runs it
```

## 2. What do you need for a durable queue and retries?

- **The command is data**, not a lambda: `{type: "SEND_EMAIL", orderId: 42}` stored in a job table or a topic. An in-memory lambda dies with the JVM.
- Write the command in the same transaction as the business change with an **outbox**: [Dual write and the outbox](https://steelreed.com/en/interview/messaging-kafka/kafka-dual-write-outbox/).
- For retries the handler must be **idempotent** (running it again does no double harm).

## 3. How does undo work in a backend?

```java
interface Command { void execute(); void undo(); }
Deque<Command> history = new ArrayDeque<>();
void run(Command c) { c.execute(); history.push(c); }
void undoLast()    { history.pop().undo(); }
```

Backends rarely have a true undo; usually it is a **compensating command** (a refund for a charge).

## Follow-up questions

- **Command vs Strategy?** A Command is "what to do" and carries its data; a Strategy is "how to do it".
- **Command message vs event?** A command goes to one handler; an event informs many parties.
- **Trap:** "`@Async` is a durable queue." It is just an in-memory executor: a restart loses pending commands.
