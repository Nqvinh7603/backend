---
title: "What is the Command pattern? Where do you meet it in a Java backend?"
level: mid
access: free
order: 550
subtopic: behavioral-patterns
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
---

## Short answer

**Command** turns **a request into an object** (`execute()`, sometimes `undo()`), separating **who creates the command** from **who runs it**. Once a command is an object, you can **queue, log, retry, run it later, or undo** it.

```mermaid
flowchart TD
  C["Client creates command"] --> Q["Queue / command log"]
  Q --> W["Invoker: executor, worker"]
  W -->|"execute()"| R["Receiver does the work"]
  W -->|"failure"| T["Retry or undo"]
```

**3 points to say:**

1. Command = **a request packaged as an object**: who creates it, who runs it and when are **decoupled**.
2. In Java: **`Runnable`/`Callable` submitted to an executor**, job queues, undo stacks, **command messages** via a broker/outbox.
3. Versus Strategy: a Command is **"what to do"** (one action with its data), a Strategy is **"how to do it"**.

## 1. What does a Command look like in Java?

```java
Callable<Report> job = () -> reportService.build(month);   // the command is an object
Future<Report> f = executor.submit(job);                   // the executor runs it
```

`ExecutorService` is the invoker: it doesn't know what the command does, only how to call `call()`. Thread pool details in [ExecutorService and thread pools](/en/interview/concurrency/executorservice-thread-pool-basics/).

## 2. What does an undo stack look like?

```java
interface Command { void execute(); void undo(); }
Deque<Command> history = new ArrayDeque<>();
void run(Command c) { c.execute(); history.push(c); }
void undoLast()    { history.pop().undo(); }
```

Real undo is rare in backends; it's usually a **compensating command** (a refund for a charge), like the compensation steps of a saga.

## 3. What do you need for a durable queue and retries?

- **The command is data**, not a lambda: `{type: "SEND_EMAIL", orderId: 42}` stored in a job table or a topic.
- A **command message** (`ChargePayment`) goes to **one** handler; an event (`PaymentCharged`) informs many parties.
- Write the command in the same transaction as the business change with an **outbox**: [Dual write and outbox](/en/interview/messaging-kafka/kafka-dual-write-outbox/).
- Retries require an **idempotent** handler: re-running an old command must not charge twice.

## Follow-up questions

- **Command vs Strategy?** Both are "an object holding behavior"; a Strategy is called many times with different data, a Command carries its own data and usually runs once.
- **Command in CQRS?** Same name, same spirit: a named write request that goes through one handler.
- **Macro command?** A command holding a list of commands, run in order; undo in reverse order.
- **Trap:** "`@Async` is a durable queue." It's just an in-memory executor: a restart loses pending commands.
