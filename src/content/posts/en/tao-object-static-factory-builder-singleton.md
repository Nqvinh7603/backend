---
title: "Creating objects properly: static factories, builders, singletons and why \"only one instance\" keeps breaking"
description: "Swap two arguments of the same type and the code still compiles; write a singleton by the book and still get 37 pairs of duplicate order numbers. When to use a constructor, a builder, a static factory or a Spring bean, and why to ask \"one within what\"."
date: 2026-11-19
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [static-factory, builder-pattern, singleton, object-creation, effective-java]
---

:::summary
A constructor is enough for a few parameters of different types. Use a builder when many parameters are optional, and a static factory when creation deserves a name or can hand back an existing object. When you hear "there must be only one", ask within what: one app, or the whole cluster.
:::

::::sheet
### Static factories instead of constructors
A **static factory** is a `static` method that returns an object. It has a name and can return an existing object or a subclass, like `List.of` and `Integer.valueOf`.

```java
public static Money of(BigDecimal a, String cur) {
  if (a.signum() == 0 && cur.equals("VND"))
    return ZERO_VND;          // cached object
  return new Money(a, cur);
}
public static Money vnd(long a) { ... }
```

### Builders for many optional parameters
Use a **builder** from about four parameters up, when several are optional. Optional values are set by name, and `build()` validates and returns an immutable object.

| Approach | Drawback |
| --- | --- |
| Telescoping constructors | Nobody can tell what `2, 1` means |
| JavaBeans + setters | Object usable before its data is complete |
| Builder | One more class to maintain |

### Choosing how to write a singleton
A **singleton** is one instance within a scope, such as one JVM. With Spring, declare a bean. Without it, use the holder idiom or an enum.

```mermaid
flowchart TD
  Q{"Only one instance"} -->|"Spring available"| B["Singleton-scoped bean"]
  Q -->|"No Spring, need lazy"| H["Holder idiom, no lock"]
  Q -->|"Resist reflection, serialization"| E["Single-constant enum"]
  Q -->|"Simplest"| F["public static final INSTANCE"]
```

### Four ways to get a second singleton instance
A `private` constructor only blocks `new` from outside. A single-constant enum stops the first three ways below.

| Way | Defence |
| --- | --- |
| Reflection | An enum, as constructor flags can be bypassed |
| Serialization | `readResolve()` returns `INSTANCE` |
| Clone | Don't implement `Cloneable` |
| Several ClassLoaders | Put the class in a shared parent ClassLoader |

### Avoiding needless objects and memory leaks
Creating objects only matters in a hot loop. Keeping references you no longer need leaks memory. Close files and connections with **try-with-resources**.

- 200 million additions take 302 ms with `Long`, 54 ms with `long`.
- Build `Pattern` and `ObjectMapper` only once.
- A hand-written stack must set popped slots to `null`.
- Copy objects with a copy constructor, avoid `clone()`.

### Remember
- A utility class has a `private` constructor that throws `AssertionError`.
- A record with a few fields needs no builder.
- Lombok's `@Builder` doesn't check your rules for you.
- Pool only expensive objects like connections and threads.
### Interview points
- Why use a static factory? → It has a name and can return existing objects or subclasses.
- How do you write a thread-safe singleton? → A Spring bean, or a holder or enum without Spring.
- Why not use `finalize()`? → It is deprecated for removal, so use try-with-resources or `Cleaner`.
### Common mistakes
- Marking a utility class `abstract`, although it can still be subclassed.
- Trusting a constructor flag to stop every use of reflection.
- Hand-rolling an object pool for lightweight objects.
::::

The pull request you are reviewing has this line:

```java
new FlightSearch("HAN", "DAD", departure, returnDate, 2, 1);
```

Two adults and one child, or one adult and two children? You have to open the class to find out. If the author swapped the last two numbers, the code still compiles, a test that uses 1 and 1 still passes, and only the customer notices, with the wrong fare. The compiler can check the type of each argument, and here both are `int`.

## Using a builder to name each parameter

A builder shows the reader which number is which:

```java
FlightSearch s = FlightSearch.builder("HAN", "DAD", LocalDate.of(2026, 12, 20))
        .returnOn(LocalDate.of(2026, 12, 24))
        .adults(2).children(1)
        .build();   // from == to or return before departure -> IllegalArgumentException
```

Required values go into `builder(...)`, so you can't leave them out. Optional ones are set by name. And since every path ends in `build()`, that is the place to check rules that involve several fields, such as the return date coming after departure. Setters give you no such place, and other code can use the object before its data is complete.

The price is another class to maintain. I only use a builder from about four parameters up, when several can be left out. A record with three clear fields is fine with `new`. If you use Lombok's `@Builder`, remember that it only generates the naming part; the rules are still yours to write.

## Using a static factory to name how an object is created

A constructor always has the name of the class and always makes a new object. A `static` method can have its own name and choose what to return:

```java
public static Money of(BigDecimal amount, String currency) {
    if (amount.signum() == 0 && currency.equals("VND")) return ZERO_VND;
    return new Money(amount, currency);
}
```

An amount of 0 VND is very common, so this method returns an existing object. That is safe because a `Money` can't change after it is created. You have used this style many times: `List.of`, `Duration.ofSeconds`, `Integer.valueOf`. It is called a static factory, and it can return a subclass as well: `List.of` gives you an internal JDK class whose name you never need to know. Its weak point is that it sits among the other static methods and is harder to find than a constructor, so stick to the familiar names: `of`, `from`, `valueOf`.

Don't start reusing objects everywhere because of this. Creating an object in Java is very cheap and only matters in a hot loop: 200 million additions take 302 ms with `Long sum` and 54 ms with `long sum`. What you should build once and keep are the expensive ones, such as `Pattern` or `ObjectMapper`.

## Writing a singleton with a Spring bean or the holder idiom

When the whole app needs only one object and you have Spring, declaring a bean is enough. By default each container keeps one, it can be injected, and a test can replace it with a mock. If you see a hand-written `getInstance()` in a Spring project, ask why it isn't a bean. Many requests use that bean at the same time, so don't keep one request's data in a field. It also lives until the app stops, and a `Map` used as a cache in there, if nothing is ever removed, grows until you run out of memory.

Without Spring, for example in a library, use this pattern, called the holder idiom:

```java
public final class Lazy {
    private Lazy() {}
    private static final class Holder { static final Lazy INSTANCE = new Lazy(); }
    public static Lazy get() { return Holder.INSTANCE; }  // created on the first get()
}
```

The JVM only initializes `Holder` when someone calls `get()`, and it takes care of several threads calling at once, so you don't write any locks.

A `private` constructor only blocks the word `new`. Reflection, serialization, `clone()`, or a class loaded by two ClassLoaders can still produce a second one. Most applications never run into this. When you do have to prevent it, write an enum with a single constant: try to create another by reflection and the JVM throws `Cannot reflectively create enum objects`. Against two ClassLoaders, even an enum doesn't help.

## A singleton on several pods creates duplicate order numbers

`OrderNumberGenerator` is a correctly written singleton. At startup it reads `max(order_no)` from the database, and each new order increments an `AtomicLong`. With one pod that works. The day the service goes from 1 pod to 3, there are 37 pairs of orders with the same number. Not one line of code changed, and the tests still pass.

Each pod is its own JVM, so there are three singletons. All three read the same `max` and count on from there. A Spring bean would do exactly the same, because it is one per container.

Anything that must be unique across the cluster belongs in the database. Switch to a sequence, call `nextval('order_no_seq')` whenever you need a number, and put a unique constraint on the order number column so that if it ever goes wrong again, the INSERT fails on the spot. Next time someone says a thing has to be a singleton, ask one more question: one per pod, or one in the whole system?

## Exercises

### Exercise 1: Find the bug in a builder for an immutable object

An AI writes a builder for `FlightSearch` and notes: "immutable, and the builder can be reused for many searches".

```java
private FlightSearch(Builder b) {
    this.from = b.from; this.to = b.to; this.adults = b.adults;
    this.airlines = b.airlines;
}
public FlightSearch build() {
    if (adults < 1) throw new IllegalArgumentException("adults >= 1");
    return new FlightSearch(this);
}
```

Find the bug, write a test that proves it, and fix it.

::::deep[Solution to Exercise 1]
The object and the builder share one `ArrayList`. Reuse the builder and the object you created earlier changes too:

```java
var b = FlightSearch.builder("HAN", "SGN", d).airline("VN");
FlightSearch first = b.build();
b.airline("VJ");
assertEquals(List.of("VN"), first.airlines());   // red: [VN, VJ]
```

Fix it with `this.airlines = List.copyOf(b.airlines)`. The second bug is that `build()` misses the rules involving several fields: `from == to`, a return before departure, more than 2 children per adult. Check them all and report every error at once.
::::

### Exercise 2: Fix duplicate order numbers with a holder or a sequence

For the 37 duplicate pairs, the AI suggests keeping `OrderNumberGenerator` but rewriting it with a `Holder` as above, "to be completely thread-safe". Does that stop the duplicates? When is a counter in memory still fine? And accounting needs invoice numbers with no gaps: can you use a sequence for those?

::::deep[Solution to Exercise 2]
It doesn't. The initialization was already safe, and so is `AtomicLong`. The duplicates come from three JVMs with three counters, and however you rewrite it there are still three.

A counter in memory works when there is only one process, such as a batch job or a command-line tool, or when each machine has its own id built into the number, [Snowflake style](https://steelreed.com/en/interview/system-design/distributed-id-generation-snowflake/).

A sequence can skip numbers, because a rolled-back transaction doesn't give its number back. If invoices must have no gaps, don't use a sequence; keep the current number in a table row, lock that row and increment it in the same transaction that creates the invoice. It is slower, since every invoice has to wait in line.
::::

## Useful phrases for interviews

- "I use a static factory when I want a name, caching, or to hide the implementation class."
- "The builder takes the required parameters up front and validates cross-field rules in build()."
- "A utility class gets a private constructor that throws; abstract would invite subclassing."
- "Outside Spring I'd use the holder idiom for a lazy singleton, or an enum if it must survive reflection and serialization."
- "Reflection, serialization, clone and multiple classloaders can all break a hand-written singleton."
- "I don't pool cheap objects; I pool connections and threads."
- "I use try-with-resources for cleanup and a Cleaner only as a safety net, never finalize."
- "A Spring singleton is one per container; if a number must be unique across pods, the database sequence owns it."
