---
title: "Nested classes and lambdas: hidden outer references, effectively final, and which kind to pick"
description: "Why a tiny listener keeps a 50 MB object from ever being collected: a closure holds what it uses. Two questions for choosing between static nested, inner, anonymous classes, lambdas and records; why lambdas only read effectively final locals; how to review AI-written callbacks and listeners."
date: 2026-11-17
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [nested-class, inner-class-memory-leak, anonymous-class, lambda, effectively-final]
---

> **Enums and nested classes** series: [1. Enums are classes](/en/posts/enum-va-nested-class) · [2. Enums in production](/en/posts/enum-trong-database-va-api) · **3. Nested classes and lambdas**

:::summary
```mermaid
flowchart LR
  G["static LISTENERS<br/>(lives forever)"] --> L["listener<br/>inner class"]
  L -->|"this$0"| J["ReportJob"]
  J --> B["50 MB buffer"]
```

- Every callback carries what it uses; inner classes, anonymous classes and lambdas that use `this` hold a strong reference to the outer object.
- Put that callback somewhere long-lived (a static event bus, an executor, a cache) and the outer object is never garbage-collected.
- Default to static nested; builders are always static; immutable data uses records; a single function uses a lambda.
- Lambdas only read effectively final locals because they receive a copy of the value; `this` in a lambda is the enclosing class.
- Reviewing AI code: which callback holds `this`, what outlives what, and who unsubscribes it.

**Read on if:** your service registers listeners, schedules tasks, or its heap keeps growing after GC.
:::

::::sheet
### The four kinds of nested class
They differ in two ways: whether they're **tied to an outer instance**, and where they can be used. Default to **static nested**.

| Kind | Tied to outer | Typical use |
| --- | --- | --- |
| Static nested | no | Builder, nodes, helper DTOs |
| Inner | yes | iterators, views on the outer |
| Local | yes, if non-static | helper inside one method |
| Anonymous | yes, if non-static | one-off implementation |

### Which one to pick
Follow the questions: just a function? needs the outer's state? immutable data? Nested records, enums and interfaces are all **implicitly static**.

```mermaid
flowchart TD
  A["Need a helper type"] --> B{"Just a function?"}
  B -->|yes| L["Lambda, method reference"]
  B -->|no| C{"Needs outer state?"}
  C -->|no| D{"Immutable data?"}
  D -->|yes| R["Nested record"]
  D -->|no| S["Static nested"]
  C -->|yes| I["Inner or anonymous"]
```

### The hidden outer reference
Inner classes, anonymous classes and lambdas that use `this` all hold a **strong reference** to the outer. Put them somewhere long-lived and the outer is never collected.

- The compiler adds a hidden `this$0` field to inner classes
- An inner listener on a static event bus: a memory leak
- Test: 50 MB buffer × 100 jobs with `-Xmx512m` is an OOM
- Fix: a static nested class taking only what it needs

### Effectively final
A lambda can run after the method returns, on another thread, so it gets a **copy of the local's value**. Reassigning would split copy and original, so Java forbids it.

```java
int count = 0;
Runnable r = () -> count++;  // compile error
// fields are fine: the lambda holds this
// streams: use count(), sum(), reduce
```

### Lambdas vs anonymous classes
A lambda isn't just shorter syntax. They differ in `this`, target type and state.

| Aspect | Anonymous | Lambda |
| --- | --- | --- |
| `this` | itself (`Demo$1`) | the enclosing class |
| Target | any interface or class | functional interface only |
| Own fields | yes | no |

### Remember
- A Builder is always a static nested class.
- Immutable data bag: use a record.
- Fixed cases carrying data: sealed interface + records.
- Logic longer than a few lines: a named method.
### Interview points
- Static nested vs inner? → Inner holds a reference to an outer instance.
- Why effectively final for lambdas? → They get a copy of the local's value.
- What is `this` in a lambda? → The enclosing class's object.
### Common mistakes
- Double brace initialization: an anonymous subclass that keeps the outer alive.
- Dodging effectively final with `int[]`, then running `parallelStream()`.
- Dropping `static` from a nested class that doesn't need the outer.
::::

## 1. The problem

Each `ReportJob` holds a 50 MB buffer and registers an event-counting listener on a static event bus. Every job finishes, yet by job 100 a service running `-Xmx512m` dies with `OutOfMemoryError`. Heap dump: `EventBus.LISTENERS -> OnPriceChanged.this$0 -> ReportJob`.

## 2. Key idea

A callback is a **closure**: a function carrying the context it uses. As long as whoever holds the closure lives, everything the closure touches lives too, including the enclosing object. The leak here is **one forgotten reference**.

The four kinds of **nested class** differ in whether they're tied to an outer instance:

| Kind | Tied to an outer instance | Typical use |
| --- | --- | --- |
| **Static nested** | No | builders, data-structure nodes, helper DTOs |
| **Inner** | Yes: the compiler adds a hidden `this$0` field | iterators, views over outer data |
| **Anonymous** | Yes, in a non-static context | extending abstract classes, multi-method interfaces |

A **lambda** that uses a field or method of the outer class captures `this`; one that doesn't, doesn't. Nested records, enums and interfaces are all **implicitly static**.

### 2.1 Which kind?

Ask: does it **need** the enclosing object, and will it **outlive** that object? If it outlives it, there must be a way to unsubscribe.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Static nested | a helper type with state that doesn't need the outer | it must read a specific outer instance's state |
| Inner | the helper only makes sense tied to the outer | it gets stored somewhere that outlives the outer |
| Lambda, method reference | one function of a functional interface | it needs its own state or several methods |
| Nested record | immutable data compared by value | objects with changing state |

### 2.2 Why effectively final?

Go, JavaScript and C# capture **the variable itself**. Java captures **a copy of the value**, so a captured local must be **effectively final** (assigned exactly once). Fields aren't restricted, because the lambda reads them through `this`.

## 3. In Java

```java
class ReportJob implements AutoCloseable {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private final AtomicInteger handled = new AtomicInteger();
    private Runnable unsubscribe;

    // Old bug: inner class OnPriceChanged used an outer field, so it had this$0 -> ReportJob.
    // Fix: static nested, given only the counter it needs.
    static final class OnPriceChanged implements Consumer<String> {
        private final AtomicInteger counter;
        OnPriceChanged(AtomicInteger counter) { this.counter = counter; }
        @Override public void accept(String event) { counter.incrementAndGet(); }
    }

    void start() { unsubscribe = EventBus.subscribe(new OnPriceChanged(handled)); }
    @Override public void close() { if (unsubscribe != null) unsubscribe.run(); }  // always unsubscribe
}
```

Other languages: C# removes handlers with `-=`; Node.js `removeEventListener`; Go cancels a `context`.

::::deep[Builders, double brace and a few details]
- **Builders must be static**: when you use a builder there's no object to be its outer yet. `HttpCall.to(url).method("POST").build()` with `Builder` as a `public static final class`.
- **Double brace** `new HashMap<>() {{ put("a", 1); }}` is an anonymous subclass of `HashMap`; since `HashMap` is `Serializable`, in a non-static method it always keeps `this$0`. Use `Map.of(...)`.
- **Since JDK 18**, javac drops `this$0` when an inner class doesn't use the outer (except `Serializable` classes). Don't rely on it: reading one field brings it back.
- **Local records** (Java 16+) are implicitly static, so they can't read the enclosing method's locals or `this`; pass values in as components.
- **Bound method references** like `config.prefix()::concat` call `config.prefix()` once at creation; the lambda `s -> config.prefix().concat(s)` calls it on every run.
::::

## 4. Working with AI

**Delegate to AI:** turning anonymous classes into lambdas, inner classes into static nested ones, writing tests that an object is collected (`WeakReference` + repeated `System.gc()`).

**Check yourself:**

- [ ] Every listener, scheduled task or callback registered somewhere long-lived has a way out (`close`, `unsubscribe`, `cancel`).
- [ ] Nested classes that don't need the outer are `static`; builders always are.
- [ ] No double brace initialization.
- [ ] Lambdas handed to executors or caches don't capture `this` by accident.

## 5. Exercises

### Exercise 1: Review "fixed the leak with a lambda"

AI replaced the inner-class listener with a lambda, noting "lambdas don't hold the outer, so the leak is gone". True? Name a test that proves it.

```java
void start() {
    EventBus.subscribe(e -> { if (e.startsWith("PRICE")) handled.incrementAndGet(); });
}
```

::::deep[Solution to Exercise 1]
- False: the lambda reads the field `handled`, so it captures `this` (`ReportJob`) and its 50 MB buffer. With no `unsubscribe`, the static bus holds it forever.
- Test: create a job, `start()`, keep a `WeakReference<ReportJob>`, drop the strong reference, call `System.gc()` a few times: the weak reference still holds the object.
- Fix: capture a local `AtomicInteger counter = handled;` and use `e -> counter.incrementAndGet()`, **and** keep the unsubscribe function and call it in `close()`. Fixing only the capture still piles listeners up in the bus.
::::

### Exercise 2: Read a growing-heap incident

After each deploy, old gen grows ~40 MB/hour and full GCs don't bring it down. Heap dump: 12,000 `OrderPoller$1` instances holding 12,000 `OrderPoller`s, rooted in a `ScheduledThreadPoolExecutor`. Each request creates an `OrderPoller` that calls `scheduler.scheduleAtFixedRate(new Runnable() {...})`. Diagnose, act within 15 minutes, fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** the anonymous `Runnable` holds `this$0 -> OrderPoller`; the periodic task is never cancelled, so the executor keeps it forever. Each request adds another task.
- **15 minutes:** restart to reclaim the heap, turn off per-request poller creation with a flag.
- **Root fix:** one poller (a bean) instead of one per request; keep the `ScheduledFuture` and `cancel(false)` when done. Add a metric for the executor's queued task count.
::::

## Summary

- Callbacks keep what they use; inner, anonymous and `this`-using lambdas keep the outer.
- Callbacks stored somewhere long-lived need a way to unsubscribe.
- Default to static nested; builders always static; immutable data as records.
- Java captures a copy of the value, so locals must be effectively final.
- Don't use double brace initialization.

Further reading: [Lambdas and the Stream API](/en/posts/lambda-va-stream-api).

## Useful phrases for interviews

- "I **default to a static nested class**; an inner class keeps an **implicit reference to the enclosing instance**, which can leak memory."
- "The heap dump showed the **path to GC roots** going through `this$0`, so the listener was keeping the whole job alive."
- "Inside a lambda, **`this` refers to the enclosing instance**, whereas in an anonymous class it's the anonymous object itself."
- "Captured locals must be **effectively final** because the lambda gets a **copy of the value**, not the variable."
- "A **builder has to be a static nested class**, because no outer instance exists yet when you use it."
- "From outside, you create an inner object with **`outer.new Inner()`**, which shows it can't exist without the outer one."
- "I'd only reach for an **anonymous class** when I need state, several methods, or to extend an abstract class."
- "**Double brace initialization** creates an anonymous subclass, so I use `Map.of` instead."
