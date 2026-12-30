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

Two adults and one child, or one adult and two children? Swap the last two numbers and the code still compiles because both are `int`, a test that uses 1 and 1 still passes, and only the customer notices, with the wrong fare.

## Using a builder to name each parameter

**From about four parameters up, when several can be left out, use a builder so the reader sees what each value is.**

```java
FlightSearch s = FlightSearch.builder("HAN", "DAD", LocalDate.of(2026, 12, 20))
        .returnOn(LocalDate.of(2026, 12, 24))
        .adults(2).children(1)
        .build();   // from == to or return before departure -> IllegalArgumentException
```

- Required values go into `builder(...)`, so you can't leave them out. Optional ones are set by name.
- `build()` is the place to check rules that involve several fields, such as the return date coming after departure. Setters give you no such place, and the object can be used before its data is complete.
- Lombok's `@Builder` only generates the naming part; the rules are still yours to write.

The price is another class to maintain. A record with three clear fields is fine with `new`.

## Using a static factory to name how an object is created

**A static factory is a `static` method that creates objects: it has its own name and can return an existing object or a subclass.**

```java
public static Money of(BigDecimal amount, String currency) {
    if (amount.signum() == 0 && currency.equals("VND")) return ZERO_VND;
    return new Money(amount, currency);
}
```

Returning an existing object is safe because a `Money` can't change after it is created. `List.of`, `Duration.ofSeconds` and `Integer.valueOf` all work this way. It is harder to find than a constructor, so stick to the familiar names: `of`, `from`, `valueOf`.

Creating an object in Java is very cheap, so don't reuse objects everywhere. It only matters in two places:

- A hot loop: 200 million additions take 302 ms with `Long sum` and 54 ms with `long sum`.
- Expensive objects such as `Pattern` or `ObjectMapper`: build them once and keep them.

## Writing a singleton with a Spring bean or the holder idiom

**In a Spring project, a singleton only needs to be a bean. Without Spring, use the holder idiom and let the JVM handle multiple threads.**

A bean can be injected, and a test can replace it with a mock. Two things to avoid:

- Keeping one request's data in a field, because many requests share the bean at the same time.
- Using a `Map` as a cache without ever removing anything, because the bean lives until the app stops.

The holder idiom, for example in a library:

```java
public final class Lazy {
    private Lazy() {}
    private static final class Holder { static final Lazy INSTANCE = new Lazy(); }
    public static Lazy get() { return Holder.INSTANCE; }  // created on the first get()
}
```

The JVM only initializes `Holder` when someone calls `get()`, so you don't write any locks.

A `private` constructor only blocks `new`. Reflection, serialization, `clone()` or two ClassLoaders can still produce a second object, though few applications run into this. To prevent it, write an enum with one constant: reflection then gets `Cannot reflectively create enum objects`. Against two ClassLoaders, even an enum doesn't help.

## A singleton on several pods creates duplicate order numbers

**A singleton is one per JVM, so anything that must be unique across the whole system belongs in the database.**

`OrderNumberGenerator` reads `max(order_no)` at startup and then increments an `AtomicLong`. The day the service goes from 1 pod to 3, three singletons count on from the same number, and there are 37 pairs of duplicate order numbers. A Spring bean would do the same.

1. Get the number from a sequence: `nextval('order_no_seq')`.
2. Put a unique constraint on the order number column, so if it goes wrong again, the `INSERT` fails on the spot.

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
