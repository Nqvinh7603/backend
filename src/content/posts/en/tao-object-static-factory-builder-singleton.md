---
title: "Creating objects properly: static factories, builders, singletons and why \"only one instance\" keeps breaking"
description: "A constructor makes the caller decide parameter order, whether a new object is created and which concrete class it is. When to move those decisions into a static factory, a builder or a container; what scope a singleton really has and four ways to break one; needless objects, obsolete references, Cleaner instead of finalize; how to review AI-written builders and singletons."
date: 2026-11-19
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [static-factory, builder-pattern, singleton, object-creation, effective-java]
---

:::summary
```mermaid
flowchart TD
  Q["Who decides how<br/>an object is created?"] --> C["The caller: constructor"]
  Q --> K["The class: static factory, builder"]
  Q --> D["The container: Spring bean"]
  Q --> DB["The database: sequence for the cluster"]
```

- A **constructor** makes the caller pass arguments by position, always creates a new object, of one concrete class.
- A **static factory** (`of`, `from`, `valueOf`) has a name and can return a cached object or a hidden subclass.
- A **builder** fits many optional parameters with cross-field rules: checked in one place, `build()`.
- "Only one instance" always has a **scope**: per ClassLoader, per container, or per cluster; many pods are many JVMs.
- Real leaks are **obsolete references**; release resources with try-with-resources, never `finalize`.

**Read on if:** your service has a hand-written `getInstance()`, or you are about to review an AI-generated builder.
:::

::::sheet
### Static factories instead of constructors
A `static` method returning an instance: it **has a name**, may return a cached object, may return a hidden subclass. The JDK uses them everywhere: `List.of`, `Integer.valueOf`, `Duration.ofSeconds`.

```java
public static Money of(BigDecimal a, String cur) {
  if (a.signum() == 0 && cur.equals("VND"))
    return ZERO_VND;          // cached object
  return new Money(a, cur);
}
public static Money vnd(long a) { ... }
```

### Builders for many optional parameters
From about four parameters, many optional: required ones go into the builder's creation, optional ones via named methods, **validation in `build()`**, producing an immutable object.

| Approach | Problem |
| --- | --- |
| Telescoping constructors | Nobody can tell what `2, 1` means |
| JavaBeans + setters | Half-built, can't be immutable |
| Builder | Named, validation in one place |

### Writing a singleton
A singleton is one instance within a scope. In Spring, use a **bean**; outside a container, choose by laziness and how much defence you need.

```mermaid
flowchart TD
  Q{"Only one instance"} -->|"Spring available"| B["Singleton-scoped bean"]
  Q -->|"No Spring, need lazy"| H["Holder idiom, no lock"]
  Q -->|"Resist reflection, serialization"| E["Single-constant enum"]
  Q -->|"Simplest"| F["public static final INSTANCE"]
```

### Four ways to break a singleton
"`private` constructor + `static` field" only blocks outside `new`. An **enum** resists the first three because the JVM itself refuses.

| Attack | Defence |
| --- | --- |
| Reflection | Flag in constructor; enum for certainty |
| Serialization | `readResolve()` returns `INSTANCE` |
| Clone | Don't implement `Cloneable` |
| Several ClassLoaders | Put it in a shared parent loader |

### Needless objects, leaks, cleanup
Object creation is cheap; worry only on the **hot path**. Forgotten references are the real leak; close off-heap resources with **try-with-resources**.

- `Long sum` 302 ms, `long sum` 54 ms
- `Pattern.compile`, `ObjectMapper`: build once
- Hand-written stack: null out popped slots
- Copy objects with copy constructors, not `clone()`

### Remember
- Utility class: `private` constructor throwing `AssertionError`.
- A record with a few fields needs no builder.
- Lombok `@Builder` doesn't validate constraints for you.
- Object pools only for expensive things: connections, threads.
### Interview points
- Static factory vs constructor? → Named, can return cached objects or subclasses.
- Which thread-safe singleton? → A Spring bean; otherwise holder or enum.
- Why not `finalize()`? → Deprecated for removal; use try-with-resources, `Cleaner`.
### Common mistakes
- Marking a utility class `abstract`: it can still be subclassed.
- Trusting a constructor flag to stop reflection completely.
- Hand-rolling an object pool for lightweight objects.
::::

## 1. The problem

`OrderNumberGenerator` is a hand-written singleton holding an `AtomicLong` loaded from `max(order_no)` at startup. The service scales from 1 to 3 pods; on day one there are **37 pairs of orders with the same number**. Not one line changed, tests still pass.

## 2. Key idea

Creating an object involves a few hidden decisions. A constructor hands most of them to the caller, and nobody says what scope "only one" means. Move each decision to whoever knows best: the class knows its rules, the container knows lifecycles, the database knows "unique across the cluster".

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Constructor | a few parameters of different types; frameworks need it (JPA, Jackson) | many same-typed parameters: swapping `adults` and `children` still compiles |
| Static factory | you need a name, caching, a hidden subclass, an `Optional` | the class is designed for inheritance |
| Builder | about four or more parameters, many optional | a record with 2–4 clear fields |
| Spring bean (singleton) | you have Spring and need injection and mocks | "unique" must hold across pods |
| Single-value enum, holder idiom | outside a container: immutable lookup tables | it has dependencies you swap in tests |
| DB sequence | unique across the cluster: order and invoice numbers | unique within one process is enough |

### 2.1 Where do singletons break?

- A `private` constructor + `static` field only blocks `new`. **Reflection**, **serialization**, `clone()` and multiple ClassLoaders still create a second one; an enum blocks the first three.
- A Spring singleton bean is "one per container", not one per cluster.
- A singleton bean is shared across threads: keep no per-request mutable state in it.

### 2.2 Are extra objects a worry?

Object creation in Java is cheap; worry only on hot paths: 200 million additions take 302 ms with `Long sum` and 54 ms with `long sum`. Build `Pattern` and `ObjectMapper` once and reuse them. A real leak is a hand-managed array that never nulls out slots it removed.

## 3. In Java

```java
// Static factory: named, returns an existing object
public static Money of(BigDecimal amount, String currency) {
    if (amount.signum() == 0 && currency.equals("VND")) return ZERO_VND;
    return new Money(amount, currency);
}

// Builder: required in builder(), optional by name, rules in build()
FlightSearch s = FlightSearch.builder("HAN", "DAD", LocalDate.of(2026, 12, 20))
        .returnOn(LocalDate.of(2026, 12, 24))
        .adults(2).children(1)
        .build();   // from == to or return before departure -> IllegalArgumentException

// Lazy singleton outside Spring: holder idiom, no locks
public final class Lazy {
    private Lazy() {}
    private static final class Holder { static final Lazy INSTANCE = new Lazy(); }
    public static Lazy get() { return Holder.INSTANCE; }  // created on the first get()
}
```

Other languages: Go uses `NewX` functions and `sync.Once`; Kotlin and Python have named arguments, so builders are rarer; a Node.js module is a singleton per process.

## 4. Working with AI

**Give the AI:** builders with tests for every rule; finding every `getInstance()`, stateful `static` field and `finalize()` in the repo.

**Check in AI-written code:**

- [ ] `build()` copies every collection (`List.copyOf`); reusing a builder doesn't change built objects.
- [ ] Cross-field rules live in `build()` or a compact constructor.
- [ ] No hand-written singletons when Spring is present.
- [ ] Cluster-wide unique values come from the database, not an in-memory counter.
- [ ] No new `finalize()` or `clone()`; resources close via try-with-resources.

## 5. Exercises

### Exercise 1: An "immutable" builder

The AI says: "`FlightSearch` is immutable and the builder can be reused for many searches".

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

Find the bug, write a test proving it, fix it.

::::deep[Solution to Exercise 1]
The object and the builder share one `ArrayList`. Reusing the builder changes objects already built:

```java
var b = FlightSearch.builder("HAN", "SGN", d).airline("VN");
FlightSearch first = b.build();
b.airline("VJ");
assertEquals(List.of("VN"), first.airlines());   // red: [VN, VJ]
```

Fix: `this.airlines = List.copyOf(b.airlines)`. Second bug: `build()` misses cross-field rules: `from == to`, return before departure, more than 2 children per adult. Check them all and report every error at once.
::::

### Exercise 2: Where order numbers come from

Back to section 1. The AI offers: (A) keep the singleton, rewritten with the holder idiom and an `AtomicLong`; (B) a Spring bean calling `nextval('order_no_seq')`. Pick one for 3 pods; when is A still acceptable?

::::deep[Solution to Exercise 2]
Pick **B**. A fixes a bug that doesn't exist (initialization was already thread-safe) and ignores the real one: each pod is a JVM with its own `AtomicLong`, all loading the same `max` and incrementing together. A sequence is the cluster-wide source of uniqueness; a bean wraps the call so it can be mocked.

A is fine with a single process (batch job, CLI), or when each node has an id baked into the number (Snowflake-style). Sequences have gaps (rollbacks lose numbers): don't use them when rules demand gapless invoice numbers.
::::

## Summary

- Static factories have names and can return cached objects or hidden subclasses.
- Builders for many optional parameters; rules in `build()`, collections always copied.
- In Spring a singleton is a bean; outside it, use the holder idiom or an enum.
- "Unique across the cluster" belongs to the database.
- No `finalize`, no `clone`: try-with-resources and copy constructors.

Read more: [Immutable objects, equals and hashCode](/en/posts/bat-bien-equals-hashcode-va-final).

## Useful phrases for interviews

- "I use a **static factory** when I want a **name**, **caching**, or to **hide the implementation class**."
- "The builder takes the **required parameters up front** and validates **cross-field rules in build()**."
- "A utility class gets a **private constructor that throws**; abstract would invite subclassing."
- "Outside Spring I'd use the **holder idiom** for a lazy singleton, or an **enum** if it must survive reflection and serialization."
- "A Spring singleton is **one per container and bean definition**, not one per JVM."
- "Reflection, serialization, **clone** and **multiple classloaders** can all break a hand-written singleton."
- "I don't pool cheap objects; I **pool connections and threads**."
- "I use **try-with-resources** for cleanup and a **Cleaner** only as a safety net, never finalize."
- "A Spring singleton is **one per container**; if a number must be unique across pods, **the database sequence owns it**."
