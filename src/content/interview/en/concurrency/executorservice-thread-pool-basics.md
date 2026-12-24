---
title: "Why use a thread pool instead of new Thread()? How do Executor, ExecutorService and ThreadPoolExecutor differ?"
level: junior
access: pro
order: 310
subtopic: thread-pools
tags: [executor, thread-pool]
posts: [executorservice-va-virtual-thread]
related: [thread-pool-sizing, interruptedexception-handling, completablefuture-vs-future, exception-in-executor-and-async-thread]
quiz:
  question: "A `ThreadPoolExecutor` has core=2, max=10 and a bounded queue of 100. Both core threads are busy and a third task arrives. What happens?"
  options:
    - "A third thread starts right away, since max=10 is not reached"
    - "The task is rejected because all core threads are busy"
    - "The task goes to the queue; extra threads start only when it is full"
    - "The thread that called `execute()` runs the task itself"
  answer: 2
  why: "The order is core → queue → max → reject: threads beyond core are created only once the queue is full. Many people assume the pool grows to max first and queues afterwards."
  wrong:
    - "Being under max does not matter: with 100 free queue slots, the task is queued first."
    - "Rejection happens only when the queue is full and the pool is at max. Here the queue is empty."
    - "That is `CallerRunsPolicy`, which applies only when a task is rejected and you chose that policy."
---

## Short answer

Creating OS threads **costs memory and time**, and `new Thread()` per task has **no limit**. A **thread pool reuses threads**, with a queue and a way to reject work when overloaded.

```mermaid
flowchart TD
  T["New task"] --> C{"Below core threads?"}
  C -->|"yes"| N["Create new thread"]
  C -->|"no"| Q{"Queue has room?"}
  Q -->|"yes"| W["Wait in queue"]
  Q -->|"no"| M{"Below max threads?"}
  M -->|"yes"| N
  M -->|"no"| R["Reject"]
```

**3 points to say:**

1. Order: core → queue → max → reject.
2. `submit` hides errors in the `Future`.
3. Shut down with `shutdown`, then `awaitTermination`.

## 1. In what order does the pool take tasks?

Like a restaurant: regular staff (core) serve first; when all are busy, guests wait in line (queue); only when the line is full are temp staff called in (max); still overloaded, guests are turned away.

```java
new ThreadPoolExecutor(2, 10, 60, SECONDS,
    new ArrayBlockingQueue<>(100),              // bounded queue
    new ThreadPoolExecutor.CallerRunsPolicy()); // overloaded: caller runs it
```

## 2. How do the three types differ?

- **`Executor`**: only `execute`.
- **`ExecutorService`**: adds `submit`, `invokeAll`, `shutdown`.
- **`ThreadPoolExecutor`**: the implementation with core, max, queue and rejection policy.

## 3. How do you shut a pool down properly?

`shutdown()` stops new tasks; `awaitTermination` waits for running tasks; past the deadline, `shutdownNow()` interrupts them.

## Follow-up questions

- **Why avoid `Executors.newFixedThreadPool`?** Its queue is unbounded, so under load memory keeps growing.
- **How do `execute` and `submit` differ on errors?** `execute` lets the thread die and prints it; `submit` stores it in the `Future`.
- **Trap:** "The pool grows to max before queuing." Threads beyond core are created only once the queue is full.
