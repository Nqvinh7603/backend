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

`new Thread()` per task costs memory and startup time, and nothing limits how many you create. A thread pool reuses threads, with a queue and a way to reject work when overloaded.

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

## 1. The order: core, queue, max, reject

This pool has core 2, max 10 and a queue of 100. Suppose 111 tasks arrive almost together and none has finished yet:

```java
new ThreadPoolExecutor(2, 10, 60, SECONDS,
    new ArrayBlockingQueue<>(100),              // bounded queue
    new ThreadPoolExecutor.CallerRunsPolicy()); // overloaded: caller runs it
```

- Tasks 1 and 2 each get a new thread.
- Tasks 3 to 102 go into the queue, even though the pool has only 2 threads.
- Tasks 103 to 110 find the queue full, so the pool adds 8 threads and reaches 10.
- Task 111 is rejected. `CallerRunsPolicy` makes the submitting thread run it, which slows the sender down.

With `new Thread()` the same load is 111 threads, and 10,000 requests are 10,000 threads.

## 2. `Executor`, `ExecutorService` and `ThreadPoolExecutor`

`Executor` is an interface with just `execute`. `ExecutorService` extends it with `submit`, `invokeAll` and `shutdown`, and it's the type your variables should have. `ThreadPoolExecutor` is the actual class underneath, where you set core, max, the queue and the rejection policy.

## 3. Shutting a thread pool down safely on deploy

Call `shutdown()` to stop taking new tasks, then `awaitTermination(30, SECONDS)` to let the existing ones finish. Past the deadline, call `shutdownNow()`: it interrupts the running threads and returns the tasks still in the queue. A task that ignores the interrupt keeps running.

## Follow-up questions

- **Why avoid `Executors.newFixedThreadPool`?** Its queue is unbounded, so sustained load runs you out of memory.
- **What if a task throws under `execute` and under `submit`?** `execute` lets the thread die and prints the error; `submit` stores it in the `Future`, and nobody sees it unless you call `get()`.
- **Trap:** With an unbounded queue, a max of 200 does nothing. The queue never fills, so the pool stays at its core size.
