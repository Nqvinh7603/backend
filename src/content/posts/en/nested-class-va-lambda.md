---
title: "Nested classes and lambdas: hidden outer references, effectively final, and which kind to pick"
description: "Each job holds 50 MB and leaves behind a listener with one line of code. By the 10th job the memory is gone, although every job finished. Follow the hidden reference inside an inner class to learn when to write a static class and when to use a lambda."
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
An inner class that uses data from the object around it keeps a hidden reference to that object, and so does a lambda. Put one of those somewhere long-lived and the whole outer object can't be cleared from memory. Write `static class` by default, and wherever you subscribe, make sure there is a moment when you unsubscribe.
:::

::::sheet
### The four kinds of nested class in Java
They differ in where they can be used and whether they are tied to an outer object. Use a **static nested class** by default.

| Kind | Tied to outer | Typical use |
| --- | --- | --- |
| Static nested | no | Builder, nodes, helper DTOs |
| Inner | yes | iterators reading the outer's data |
| Local | yes, in a non-static method | helper inside one method |
| Anonymous | yes, in a non-static method | class used only once |

### Choose a lambda, record, static nested or inner class
Answer the questions in the diagram in order. Nested records, enums and interfaces are always static.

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

### The hidden this$0 reference causes memory leaks
Inner classes, anonymous classes and lambdas that use the outer's data keep a **hidden reference** to the outer object. If they sit somewhere long-lived, the GC can't clear the outer.

- The compiler adds a hidden `this$0` field to inner classes
- A listener in a `static` list keeps the outer alive
- With 50 MB per job and `-Xmx512m`, memory runs out at job 10
- Fix it with a static nested class and unsubscribe when done

### Effectively final variables in lambdas
A lambda keeps a copy of the local variable's value. Java requires the variable to be **effectively final**, assigned only once, so the copy always matches.

```java
int count = 0;
Runnable r = () -> count++;  // compile error
// fields are fine: the lambda holds this
// streams: use count(), sum(), reduce
```

### Lambdas compared with anonymous classes
They differ in what `this` means, which types they can create and whether they have fields.

| Aspect | Anonymous | Lambda |
| --- | --- | --- |
| `this` | itself (`Demo$1`) | the outer class's object |
| Can create | interface, non-final class | functional interface only |
| Own fields | yes | no |

### Remember
- A Builder is always a static nested class.
- Use a record for data that never changes.
- For a fixed set of cases, use a sealed interface and records.
- Move a lambda longer than a few lines into a named method.
### Interview points
- How do static nested and inner classes differ? → An inner class is tied to an object of the outer class.
- Why must captured locals be effectively final? → The lambda keeps a copy of the value.
- What is `this` in a lambda? → It is the outer class's object.
### Common mistakes
- Using double brace initialization, whose anonymous class can keep the outer alive.
- Counting with an `int[]` in `parallelStream()`, which can miscount.
- Forgetting `static` on a nested class that doesn't need the outer.
::::

The reporting service runs for a few minutes and then dies with `OutOfMemoryError: Java heap space`. It has 512 MB of memory (`-Xmx512m`), each job needs 50 MB, and the jobs run one after another. Every job finishes with the right result. Yet at the 10th job there is no memory left, as if the nine before it had never ended.

## Inner classes keep a hidden this$0 reference to the outer object

While it runs, the job wants to count how many times a price changes. It registers a listener, an object that gets called on every event:

```java
class ReportJob {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private int handled;

    class OnPriceChanged implements Consumer<String> {
        @Override public void accept(String event) { handled++; }
    }

    void start() { EventBus.subscribe(new OnPriceChanged()); }
}
```

`EventBus` keeps its listeners in a `static` list, and that list lives until the program stops. Ten listeners with one line of code each don't look like they need much memory.

Java clears memory with a garbage collector (GC): an object that nothing points to any more is removed. To find out who is still holding a `ReportJob`, save the memory to a file (a heap dump) and follow the references. The answer is `EventBus.LISTENERS -> OnPriceChanged.this$0 -> ReportJob`.

```mermaid
flowchart LR
  G["static LISTENERS<br/>(lives forever)"] --> L["listener<br/>inner class"]
  L -->|"this$0"| J["ReportJob"]
  J --> B["50 MB buffer"]
```

You never wrote a field called `this$0`. `OnPriceChanged` is an inner class: it sits inside another class and has no `static` keyword. It can say `handled++`, and `handled` belongs to one particular `ReportJob`, so it has to remember which job that is. The compiler takes care of this by adding a hidden field that points to the outer object. So the list holds the listener, the listener holds the job, and the job holds 50 MB. (Since JDK 18 the compiler leaves the field out when the inner class uses nothing from outside, but reading a single field is enough for the compiler to add it again.)

## Fix the memory leak with a static nested class and close()

The listener only needs the counter, so I give it exactly that:

```java
class ReportJob implements AutoCloseable {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private final AtomicInteger handled = new AtomicInteger();
    private Runnable unsubscribe;

    static final class OnPriceChanged implements Consumer<String> {
        private final AtomicInteger counter;
        OnPriceChanged(AtomicInteger counter) { this.counter = counter; }
        @Override public void accept(String event) { counter.incrementAndGet(); }
    }

    void start() { unsubscribe = EventBus.subscribe(new OnPriceChanged(handled)); }
    @Override public void close() { if (unsubscribe != null) unsubscribe.run(); }
}
```

With the word `static`, `OnPriceChanged` becomes a static nested class. It still sits inside `ReportJob`, where it is easy to find, but it has no hidden field. To count anything it must receive a counter through its constructor. The counter is now a separate `AtomicInteger` object that both the job and the listener point to, and it is the only thing kept alive.

The other part to fix is `close()`. `subscribe` returns a function that cancels the subscription, and you call it when the job is done. Skip that and the listeners still pile up in the list, just smaller ones. `AutoCloseable` lets you write `try (var job = new ReportJob()) { … }`, and Java calls `close` for you. With 100 jobs and the same 512 MB, every job now finishes without running out of memory.

When I review code, I search for `subscribe`, `addListener` and `scheduleAtFixedRate`, and check that each has a matching cancel. Most memory leaks of this kind can be found that way.

## Lambdas keep this and only accept effectively final variables

A lambda is a short function written right where you need it, such as `event -> counter.incrementAndGet()`. It only keeps what it uses. But using the name of a field also uses `this`, because `handled` really means `this.handled`. The lambda then holds the whole object, just like an inner class.

For variables declared inside a method, Java does something different:

```java
int count = 0;
Runnable r = () -> count++;
// error: local variables referenced from a lambda expression must be final or effectively final
```

A lambda may run after the method has ended, when `count` no longer exists. So Java copies the variable's value into the lambda. If you could change it, the copy and the original would drift apart, and that is why Java wants the variable to be assigned exactly once, which is called effectively final. If you need to count, use an `AtomicInteger`: the variable keeps pointing to the same object, and only the number inside that object changes.

## Choose a static nested class, record, lambda or inner class

Start by asking whether the nested class needs the outer object at all. Usually it doesn't, so write `static class`. A builder is always one of these, because the object it builds doesn't exist yet when you call it. If it only holds a few values that never change, a `record` is shorter, and a record placed inside another class is static already.

If all you need is one function, use a lambda. In older code you will also meet anonymous classes, like `new Runnable() { … }`. They hold on to the outer object the way an inner class does, and today they are only worth it when you have to write several methods at once. Keep the inner class without `static` for objects that exist only as long as the outer object, such as an iterator walking through that very list.

## Exercises

### Exercise 1: Check whether a lambda still holds the outer object

An AI replaces the inner class from the start of this post with a lambda and writes: "lambdas don't hold the outer object, so the leak is gone". Is that true? Think of a test that proves it.

```java
void start() {
    EventBus.subscribe(e -> { if (e.startsWith("PRICE")) handled.incrementAndGet(); });
}
```

::::deep[Solution to Exercise 1]
It isn't. The lambda reads the field `handled`, so it holds `this`, which means the whole `ReportJob` and its 50 MB. Nothing cancels the subscription either.

Test: create a job, call `start()`, keep it in a `WeakReference<ReportJob>` (a reference that doesn't stop the GC), drop the `job` variable and call `System.gc()` a few times. If the job was cleared, the `WeakReference` returns `null`. With the code above it still returns the object.

The fix: declare `AtomicInteger counter = handled;` in `start()` and write `e -> counter.incrementAndGet()`, so the lambda holds only the counter. Then keep the unsubscribe function and call it in `close()`. If you don't unsubscribe, the listeners still pile up.
::::

### Exercise 2: Read a heap dump when memory keeps growing

Since the deploy, memory grows by about 40 MB an hour and the GC doesn't bring it down. The heap dump has 12,000 `OrderPoller$1` objects holding 12,000 `OrderPoller`s, all inside a `ScheduledThreadPoolExecutor` (a timer that runs repeated tasks). Each request creates an `OrderPoller`, which calls `scheduler.scheduleAtFixedRate(new Runnable() {...})`. What is going on, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
`OrderPoller$1` is the compiler's name for the first anonymous class in `OrderPoller`, which is that `Runnable`. It holds the `OrderPoller` through `this$0`. Nobody cancels the repeated task, so the timer keeps it forever, and each request adds another one.

In the first 15 minutes, restart to get the memory back, and switch off the feature that creates pollers if there is a flag for it.

The real fix is one poller for the whole application. If you do need a repeated task per order, keep the `ScheduledFuture` that `scheduleAtFixedRate` returns and call `cancel(false)` when it is done. Also watch how many tasks are waiting in the timer. If that number only goes up, some tasks are never cancelled.
::::

## Useful phrases for interviews

- "I **default to a static nested class**; an inner class keeps an **implicit reference to the enclosing instance**, which can leak memory."
- "The heap dump showed the **path to GC roots** going through `this$0`, so the listener was keeping the whole job alive."
- "Inside a lambda, **`this` refers to the enclosing instance**, whereas in an anonymous class it's the anonymous object itself."
- "Captured locals must be **effectively final** because the lambda gets a **copy of the value**, not the variable."
- "A **builder has to be a static nested class**, because no outer instance exists yet when you use it."
- "From outside, you create an inner object with **`outer.new Inner()`**, which shows it can't exist without the outer one."
- "I'd only reach for an **anonymous class** when I need state, several methods, or to extend an abstract class."
- "**Double brace initialization** creates an anonymous subclass, so I use `Map.of` instead."
