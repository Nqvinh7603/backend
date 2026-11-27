---
title: "Creating and destroying objects properly: static factories, builders, singletons and how singletons break"
description: "When to use a static factory method instead of a constructor, builders for objects with many optional parameters, utility classes, five ways to write a singleton and four ways to break one (reflection, serialization, clone, multiple ClassLoaders) with experiments, avoiding needless objects, obsolete references, Cleaner instead of finalize, and copy constructors instead of clone."
date: 2026-11-19
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [static-factory, builder-pattern, singleton, object-creation, effective-java]
---

Real backend code creates objects with plenty besides constructors: `List.of`, `Instant.now()`, DTO builders, singleton beans. This post is the set of rules I use for creating and destroying objects, with experiments showing why a "textbook" singleton still breaks. Read [classes, constructors and static](/en/posts/lap-trinh-huong-doi-tuong) and [immutable objects](/en/posts/bat-bien-equals-hashcode-va-final) first.

:::summary
- Static factories (`of`, `from`, `valueOf`) have names and may return a cached object or a hidden subclass; the price: harder subclassing, less docs visibility.
- A builder fits many optional parameters and cross-field rules: validation lives in `build()`, and the resulting object is immutable.
- A hand-written singleton is broken by reflection, serialization, clone and multiple ClassLoaders. A one-constant enum resists the first three; in Spring, use a bean.
- Avoid needless objects on hot paths (boxing in a loop is ~5x slower); a home-made object pool only pays for expensive objects (connections, threads).
- Trap #1: a self-managed array/collection that doesn't `null` out removed elements leaks memory; release resources with try-with-resources, not `finalize`.

**Picture it:** a constructor is the factory's back door: everyone who walks through gets a brand-new product. A static factory is a named sales counter that may hand you something from stock. A builder is an order form you fill in step by step and submit once. A singleton is "only one of these exists", and reflection, serialization and clone are three secret photocopiers.
:::

**At a glance:**

```mermaid
flowchart TD
  Q{"How to create it?"} -->|"few parameters, clear meaning"| C["Constructor"]
  Q -->|"need a name, cache, hidden subclass"| SF["Static factory: of/from/valueOf"]
  Q -->|"many optional parameters"| B["Builder + validation in build()"]
  Q -->|"exactly one instance"| S{"Using Spring?"}
  S -->|yes| BEAN["Singleton-scoped bean"]
  S -->|no| EN["One-constant enum / holder idiom"]
  Q -->|"only static methods"| U["Utility class: private constructor"]
```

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

## 1. Static factory methods instead of constructors

**Key idea:** a `static` method that returns an instance: it has a name, needn't create a new object, and may return any subtype.

```java
public final class Money {
    private static final Money ZERO_VND = new Money(BigDecimal.ZERO, "VND");
    private final BigDecimal amount;
    private final String currency;

    private Money(BigDecimal amount, String currency) { this.amount = amount; this.currency = currency; }

    public static Money of(BigDecimal amount, String currency) {          // the name states the intent
        if (amount.signum() == 0 && currency.equals("VND")) return ZERO_VND;   // return an existing object
        return new Money(amount, currency);
    }
    public static Money vnd(long amount) { return of(BigDecimal.valueOf(amount), "VND"); }
    public static Money parse(String text) {                              // "150000 VND"
        String[] parts = text.trim().split("\\s+");
        return of(new BigDecimal(parts[0]), parts[1]);
    }
}
```

| Advantage | Example |
| --- | --- |
| A name | `Money.vnd(150_000)`, `Money.parse("150000 VND")` |
| No obligation to create | `Integer.valueOf(100)` returns a cached object (-128..127) |
| Hidden subclasses | `EnumSet.noneOf` returns `RegularEnumSet` or `JumboEnumSet` |
| The returned class may not exist when the API is written | `DriverManager.getConnection` |

Naming conventions: `from` (type conversion), `of` (aggregation), `valueOf`, `getInstance`/`instance` (may be shared), `create`/`newInstance` (always new), `getXxx`/`newXxx` when it lives in another class (`Files.newBufferedReader`).

::::deep[The four advantages in detail; static factory or constructor]
The JDK uses them everywhere: `List.of`, `Integer.valueOf`, `Optional.empty`, `EnumSet.noneOf`, `Duration.ofSeconds`.

- **A name**: two constructors that both take one `String` can't even both be declared.
- **No obligation to create**: `Boolean.valueOf` only has two objects. Immutable classes benefit most.
- **Hidden subclasses**: `RegularEnumSet` (≤ 64 constants, one `long`); `List.of` returns different internal classes depending on size. Callers only know the interface, and the JDK can change the implementation without anyone changing code.
- **A class that doesn't exist yet**: `DriverManager.getConnection` returns the `Connection` of a driver loaded at run time (the service provider idea).

:::tradeoff[Static factory or public constructor]{level=mid}
- **Static factory** wins when:
  - several ways to create share the same parameter types;
  - you want caching or control over instance count;
  - you want to hide the implementation class;
  - you want to validate and return different results (`Optional`, sealed types).
- **Constructor** wins when: the class is simple, frameworks need it (JPA needs a no-arg constructor, Jackson uses constructors by default), or the class is designed for inheritance. A class with only `private` constructors can't be subclassed; for immutable classes that's a feature.
- Minor downside: static factories don't stand out in Javadoc the way constructors do; conventional names help readers guess them.
:::
::::

## 2. Builders for objects with many optional parameters

**Key idea:** from about four parameters, many optional: required ones go into the builder's creation, optional ones through named methods, and `build()` checks the rules before creating an immutable object.

| Older approach | Problem |
| --- | --- |
| Telescoping constructors | `new FlightSearch("HAN", "SGN", d, null, 2, 1, BUSINESS)`: nobody can tell what `2` and `1` mean; swapping the two `int`s still compiles |
| JavaBeans (empty constructor + setters) | Half-built between setters, can't be immutable, nowhere to check cross-field rules |

```java
FlightSearch search = FlightSearch.builder("HAN", "DAD", LocalDate.of(2026, 12, 20))   // required
        .returnOn(LocalDate.of(2026, 12, 24))                                            // optional, named
        .adults(2).children(1)
        .cabin(Cabin.BUSINESS)
        .airline("VN").airline("VJ")
        .build();                                          // validates, then creates an immutable object
```

Lombok's `@Builder` generates the boilerplate but does **not** validate anything or distinguish required parameters.

:::til[A record with a few fields doesn't need a builder]{level=mid}
With 2–4 fields of clear meaning, `new DateRange(from, to)` or `DateRange.of(from, to)` is enough.
:::

::::deep[Nested builders, Lombok and records]
A builder is usually a static nested class of the class it builds (why: [nested classes](/en/posts/nested-class-va-lambda)). With Lombok, the rules still have to be written by hand (in the constructor or a customized `build()`).

A record gives you the canonical constructor, `equals`, `hashCode` and `toString`; validation goes in the compact constructor. A builder pays off when there are many optional parameters or the object is assembled step by step (from query parameters, from several sources). Records and compact-constructor validation are in [Java 17, 21 and 25](/en/posts/java-17-21-record-sealed-pattern-matching).
::::

## 3. Utility classes: preventing instantiation

**Key idea:** a class with only `static` methods (like `Collections`, `Objects`) gets a `private` constructor that throws `AssertionError`; `abstract` is wrong because it can still be subclassed.

```java
public final class Slugs {
    private Slugs() { throw new AssertionError("utility class"); }   // also blocks reflection from inside the class
    public static String of(String title) {
        return title.toLowerCase(Locale.ROOT).trim().replaceAll("[^a-z0-9]+", "-");
    }
}
```

Logic with state or that must be mocked in tests (calling APIs, reading the system clock) should be an injected bean, not `static`.

::::deep[When not to write a utility class]
Marking it `abstract` also wrongly suggests it was designed for inheritance. An injectable `Clock` beats `LocalDate.now()` scattered through the code (see [dates and times in the backend](/en/posts/datetime-timezone-cho-backend)).
::::

## 4. Five ways to write a singleton

**Key idea:** in Spring, use a singleton-scoped bean; outside a container, choose between `static final` (eager), the holder idiom (lazy, lock-free) and a one-constant enum (reflection- and serialization-proof).

| Approach | Lazy? | Thread-safe? | Resists reflection/serialization? | Notes |
| --- | --- | --- | --- | --- |
| `public static final INSTANCE` | no | yes (class init) | no | simplest |
| `private static final` + `getInstance()` | no | yes | no | can change how it's created without changing the API |
| Holder idiom | yes | yes, no locks | no | relies on lazy class initialization |
| Double-checked locking + `volatile` | yes | yes if `volatile` is right | no | long, easy to get wrong; rarely needed |
| One-constant enum | no | yes | **yes** | can't extend another class |

```java
public final class Lazy {
    private Lazy() { System.out.println("  Lazy() runs"); }
    private static final class Holder { static final Lazy INSTANCE = new Lazy(); }
    public static Lazy get() { return Holder.INSTANCE; }
    public static void hello() { System.out.println("  hello, no instance yet"); }
}
```

```text
holder idiom:
  hello, no instance yet        ← calling another static method creates nothing
  Lazy() runs                   ← first get()
                                ← second get(): nothing printed
```

::::deep[Holder idiom, DCL, and hand-written singleton vs Spring bean]
The holder idiom: the nested `Holder` class is only initialized when `get()` is first called, and the JVM guarantees class initialization runs exactly once under a lock (see [a class's life](/en/posts/jvm-vung-nho-va-classloader)).

Double-checked locking and why it breaks without `volatile` are in [race conditions, volatile and deadlocks](/en/posts/race-condition-volatile-deadlock); the full enum singleton is in [enums in production](/en/posts/enum-trong-database-va-api).

:::tradeoff[Hand-written singleton or Spring bean]{level=mid}
- **Static singleton** (`getInstance()`): global state, called directly everywhere so hard to replace with a fake in tests, dependencies hidden (not visible in a constructor). Fits things with no dependencies that never need replacing: immutable lookup tables, formatters.
- **Singleton-scoped bean**: one instance per container, injected through constructors so it's visible and mockable, and the container manages its lifecycle (`@PostConstruct`, shutdown). Note: a Spring "singleton" is one instance **per container and per bean definition**, not per JVM; two `ApplicationContext`s mean two instances.
- Both are shared across threads: mutable fields must be thread-safe or absent.
:::
::::

## 5. Four ways to break a singleton and how to resist

**Key idea:** "`private` constructor + `static` field" only blocks `new` from outside; an enum resists the first three because the JVM itself refuses.

Experiment on JDK 21 with `Registry` (hand-written singleton deliberately `implements Serializable, Cloneable`), `SafeRegistry` (defended) and an enum:

```text
reflection    : false      ← c.setAccessible(true); c.newInstance() makes a second instance
serialization : false      ← readObject creates a new object
clone         : false      ← super.clone() copies the object
safe reflect  : SafeRegistry already has an instance
safe serialize: true
enum reflect  : Cannot reflectively create enum objects
enum serialize: true
```

| Attack | Why it works | Defence |
| --- | --- | --- |
| Reflection | `setAccessible(true)` calls the `private` constructor | the constructor checks a flag and throws; for certainty use an enum |
| Serialization | deserialization creates objects through its own mechanism, without the class's constructor | `readResolve()` returning `INSTANCE`; instance fields `transient`; or use an enum |
| Clone | `Object.clone()` copies field by field | don't implement `Cloneable`; if a superclass does, override `clone()` to throw `CloneNotSupportedException` |
| Multiple ClassLoaders | a class is identified by name + loader, each loader has its own `static` fields | put the singleton class in a shared parent loader; or accept "one per loader" |

:::pitfall[A flag check in the constructor is not an absolute defence]{level=senior}
Reflection can reset the flag; a real "only one instance" requirement belongs in a database sequence or a distributed lock.
:::

::::deep[Why a flag isn't enough and an enum is stronger]
`SafeRegistry` throws when its constructor runs a second time. But anyone with reflection can also reset the `created` flag to `false` and call it again, or use `sun.misc.Unsafe.allocateInstance` to create an object without running the constructor. Defensive code stops accidental misuse, not a determined caller with full access to the JVM.

An enum is stronger because the JVM itself refuses: `Constructor.newInstance` on an enum throws `IllegalArgumentException`, and deserializing an enum always looks up the existing constant by name. If "only one instance" is a real business requirement (say, a sequence-number generator), don't put it in an object inside one JVM; a service running several pods has several JVMs anyway.
::::

## 6. Avoiding needless objects and obsolete references

**Key idea:** creating objects in Java is cheap (TLABs, generational GC), so only worry on hot paths; forgetting to drop references is the real memory leak.

| Worth fixing | Fix |
| --- | --- |
| Boxing in a loop: 200 million numbers, `Long sum` 302 ms, `long sum` 54 ms (JDK 21) | Primitives, primitive streams (`mapToLong`) |
| `Pattern.compile`, `ObjectMapper` rebuilt every time | Build once, keep it in a `static final` field or a bean |
| `new String("x")`, `new Boolean(true)` | Literals and `valueOf` |

:::pitfall[A self-managed array that doesn't null out dropped elements leaks memory]{level=mid}
A hand-written stack must set `items[size] = null` on pop, or the GC can't reclaim the object.
:::

::::deep[Needless objects, object pools, and a hand-written stack that leaks]
- Boxing also caused 39 GCs just to clean up `Long`s.
- `String.matches` compiles on each call; avoid it in frequently called methods. Don't create a new `ObjectMapper` per request.
- `new String("x")` is pointless for immutable types.

Don't: write your own object pool for lightweight objects (pools make GC harder and add synchronization bugs). Pools only pay off for truly expensive or externally limited things: database connections ([HikariCP](/en/posts/connection-pool-hikaricp)), threads.

When a class manages its own memory (an internal array, a cache, a listener list), the GC can't know which elements are "gone":

```java
public class BoundedStack<E> {
    private Object[] items = new Object[16];
    private int size;

    public void push(E e) { /* grow if needed */ items[size++] = e; }

    @SuppressWarnings("unchecked")
    public E pop() {
        if (size == 0) throw new NoSuchElementException();
        E e = (E) items[--size];
        items[size] = null;          // without this line the array still holds the popped object
        return e;
    }
}
```

Without the `null` assignment, a stack that once held a million elements and popped them all still keeps a million live objects. The JDK's `ArrayList.remove` and `ArrayDeque.poll` both null out slots for this reason. Rule: only null out when the class manages its own memory; for locals, letting them go out of scope is enough. Three leaks from the same family: unbounded caches, listeners/callbacks never deregistered, `ThreadLocal`s on pool threads. Finding leaks with heap dumps is in [garbage collection and OOM](/en/posts/garbage-collector-g1-zgc-va-oom).
::::

## 7. Destroying and copying objects: try-with-resources, Cleaner, copy constructors

**Key idea:** close off-heap resources with try-with-resources; a `Cleaner` is only a safety net; copy with a copy constructor, not `clone()`.

| Mechanism | How to use it |
| --- | --- |
| try-with-resources with `AutoCloseable` | The main tool: closes in reverse order, keeps suppressed exceptions |
| `Cleaner` (JDK 9) | A fallback in `close()` for when users forget to close |
| `finalize()` | Deprecated for removal (JDK 18): don't write new ones |

:::pitfall[`clone()` and `Cloneable` are a broken design; don't use them for new classes]{level=mid}
`Object.clone()` copies **shallowly** and can't deep-copy `final` fields; use a copy constructor or copy factory.

```java
public Itinerary(Itinerary other) {                 // copy constructor
    this.code = other.code;
    this.legs = new ArrayList<>(other.legs);        // deep-copy exactly what needs it
}
public static Itinerary copyOf(Itinerary other) { return new Itinerary(other); }   // copy factory
```
:::

::::deep[Why to drop finalize and clone]
- Off-heap resources: files, sockets, connections, locks. try-with-resources details in [exceptions in Java](/en/posts/exception-trong-java).
- **`finalize()`**: no idea when (or whether) it runs, runs on an unknown thread, keeps the object alive for an extra GC cycle, and used to be a security hole (finalizer attacks).
- **`Cleaner`** registers a cleanup action that runs once the object is unreachable; use it in a class wrapping a native resource, not as a substitute for `close()`.
- `Cloneable` is a marker interface with no `clone` method; `Object.clone()` is `protected`, returns `Object`, throws a checked exception; reference fields still point at the same objects. A `final` field pointing at a mutable object can't be deep-copied inside `clone()`. Subclasses must remember to call `super.clone()`.
- Acceptable exception: `array.clone()` for arrays (fast, correct, shallow per element). Immutable classes need no copying at all.
::::
## Exercises

### Exercise 1: a builder for flight search

**Task:** write an immutable `FlightSearch` with a builder: required `from`, `to`, `departDate`; optional `returnDate`, `adults` (default 1), `children` (default 0), `cabin` (default `ECONOMY`), a list of airlines. `build()` must reject: `from == to`, a return date before departure, `adults < 1`, total passengers outside 1..9, more than 2 children per adult, and report **all** errors at once.

::::deep[Solution to Exercise 1]
```java
import java.time.LocalDate;
import java.util.*;

public final class FlightSearch {
    public enum Cabin { ECONOMY, BUSINESS }

    private final String from, to;
    private final LocalDate departDate, returnDate;   // returnDate null = one way
    private final int adults, children;
    private final Cabin cabin;
    private final List<String> airlines;

    private FlightSearch(Builder b) {
        this.from = b.from; this.to = b.to;
        this.departDate = b.departDate; this.returnDate = b.returnDate;
        this.adults = b.adults; this.children = b.children;
        this.cabin = b.cabin;
        this.airlines = List.copyOf(b.airlines);       // immutable copy: later builder changes don't leak in
    }

    public static Builder builder(String from, String to, LocalDate departDate) {   // required parameters
        return new Builder(from, to, departDate);
    }

    public static final class Builder {
        private final String from, to;
        private final LocalDate departDate;
        private LocalDate returnDate;
        private int adults = 1, children = 0;
        private Cabin cabin = Cabin.ECONOMY;
        private final List<String> airlines = new ArrayList<>();

        private Builder(String from, String to, LocalDate departDate) {
            this.from = Objects.requireNonNull(from, "from");
            this.to = Objects.requireNonNull(to, "to");
            this.departDate = Objects.requireNonNull(departDate, "departDate");
        }
        public Builder returnOn(LocalDate d) { this.returnDate = d; return this; }
        public Builder adults(int n) { this.adults = n; return this; }
        public Builder children(int n) { this.children = n; return this; }
        public Builder cabin(Cabin c) { this.cabin = Objects.requireNonNull(c); return this; }
        public Builder airline(String code) { this.airlines.add(code); return this; }

        public FlightSearch build() {                   // cross-field rules checked in one place
            List<String> errors = new ArrayList<>();
            if (from.equals(to)) errors.add("from == to");
            if (returnDate != null && returnDate.isBefore(departDate)) errors.add("returnDate < departDate");
            if (adults < 1) errors.add("adults >= 1");
            if (children < 0 || adults + children > 9) errors.add("total passengers 1..9");
            if (children > 2 * adults) errors.add("at most 2 children per adult");
            if (!errors.isEmpty()) throw new IllegalArgumentException(String.join("; ", errors));
            return new FlightSearch(this);
        }
    }

    @Override public String toString() {
        return from + "→" + to + " " + departDate + (returnDate == null ? " (one way)" : " ↩ " + returnDate)
                + ", " + adults + "A " + children + "C, " + cabin + (airlines.isEmpty() ? "" : ", " + airlines);
    }

    public static void main(String[] args) {
        LocalDate d = LocalDate.of(2026, 12, 20);
        System.out.println(FlightSearch.builder("HAN", "SGN", d).build());
        System.out.println(FlightSearch.builder("HAN", "DAD", d).returnOn(d.plusDays(4))
                .adults(2).children(1).cabin(Cabin.BUSINESS).airline("VN").airline("VJ").build());
        try {
            FlightSearch.builder("HAN", "HAN", d).returnOn(d.minusDays(1)).adults(1).children(3).build();
        } catch (IllegalArgumentException e) {
            System.out.println("error: " + e.getMessage());
        }
    }
}
```

```text
HAN→SGN 2026-12-20 (one way), 1A 0C, ECONOMY
HAN→DAD 2026-12-20 ↩ 2026-12-24, 2A 1C, BUSINESS, [VN, VJ]
error: from == to; returnDate < departDate; at most 2 children per adult
```

Three decisions worth mentioning in an interview:
- required parameters sit in `builder(...)` so they can't be forgotten;
- `List.copyOf` so the builder can't change the object after creation;
- all errors are collected so the client fixes them in one go (like DTO validation returning every field error).
::::

### Exercise 2: break and then fix a singleton

**Task:** write a `Registry` singleton (`private static final INSTANCE`, `private` constructor, `implements Serializable, Cloneable`). Show that reflection, serialization and clone each produce a second instance. Then write a `SafeRegistry` that blocks all three and compare it with an enum.

::::deep[Solution to Exercise 2]
```java
import java.io.*;

public class Registry implements Serializable, Cloneable {
    private static final Registry INSTANCE = new Registry();
    private Registry() {}
    public static Registry getInstance() { return INSTANCE; }
    @Override public Registry clone() throws CloneNotSupportedException { return (Registry) super.clone(); }
}
```

```java
import java.io.*;

public final class SafeRegistry implements Serializable {
    private static final SafeRegistry INSTANCE = new SafeRegistry();
    private static boolean created;

    private SafeRegistry() {
        synchronized (SafeRegistry.class) {
            if (created) throw new IllegalStateException("SafeRegistry already has an instance");
            created = true;
        }
    }
    public static SafeRegistry getInstance() { return INSTANCE; }

    @Serial private Object readResolve() { return INSTANCE; }   // deserialization returns the existing one
    // not Cloneable: Object.clone() would throw CloneNotSupportedException
}
```

```java
import java.io.*;
import java.lang.reflect.*;

public class Break {
    enum Single { INSTANCE }

    static Object roundTrip(Object o) throws Exception {
        var bos = new ByteArrayOutputStream();
        try (var out = new ObjectOutputStream(bos)) { out.writeObject(o); }
        try (var in = new ObjectInputStream(new ByteArrayInputStream(bos.toByteArray()))) { return in.readObject(); }
    }

    public static void main(String[] args) throws Exception {
        Registry r = Registry.getInstance();
        Constructor<Registry> c = Registry.class.getDeclaredConstructor();
        c.setAccessible(true);
        System.out.println("reflection    : " + (c.newInstance() == r));
        System.out.println("serialization : " + (roundTrip(r) == r));
        System.out.println("clone         : " + (r.clone() == r));

        SafeRegistry s = SafeRegistry.getInstance();
        Constructor<SafeRegistry> sc = SafeRegistry.class.getDeclaredConstructor();
        sc.setAccessible(true);
        try { sc.newInstance(); }
        catch (InvocationTargetException e) { System.out.println("safe reflect  : " + e.getCause().getMessage()); }
        System.out.println("safe serialize: " + (roundTrip(s) == s));

        Constructor<?> ec = Single.class.getDeclaredConstructors()[0];
        ec.setAccessible(true);
        try { ec.newInstance("X", 1); }
        catch (IllegalArgumentException e) { System.out.println("enum reflect  : " + e.getMessage()); }
        System.out.println("enum serialize: " + (roundTrip(Single.INSTANCE) == Single.INSTANCE));
    }
}
```

```text
reflection    : false
serialization : false
clone         : false
safe reflect  : SafeRegistry already has an instance
safe serialize: true
enum reflect  : Cannot reflectively create enum objects
enum serialize: true
```

Two subtle points: an exception from a constructor called through reflection is wrapped in `InvocationTargetException`; and `readResolve` must return `Object`, `private` is enough (`@Serial` lets the compiler check the signature). The last line of defence is still the enum, as the pitfall in section 5 explains.
::::

## Remember

- [ ] Static factory: a name, cached objects, hidden subclasses; follow the naming conventions.
- [ ] Builder for many optional parameters; rules checked in `build()`; a record with a few fields doesn't need one.
- [ ] Utility class: a `private` constructor that throws `AssertionError`.
- [ ] A singleton in Spring is a bean; outside Spring use the holder idiom or an enum.
- [ ] Four ways to break a singleton: reflection, serialization, clone, multiple ClassLoaders.
- [ ] No `finalize`, no `clone`: use try-with-resources and copy constructors.

## Useful phrases for interviews

- "I use a **static factory** when I want a **name**, **caching**, or to **hide the implementation class**."
- "The builder takes the **required parameters up front** and validates **cross-field rules in build()**."
- "A utility class gets a **private constructor that throws**; abstract would invite subclassing."
- "Outside Spring I'd use the **holder idiom** for a lazy singleton, or an **enum** if it must survive reflection and serialization."
- "A Spring singleton is **one per container and bean definition**, not one per JVM."
- "Reflection, serialization, **clone** and **multiple classloaders** can all break a hand-written singleton."
- "I don't pool cheap objects; I **pool connections and threads**."
- "I use **try-with-resources** for cleanup and a **Cleaner** only as a safety net, never finalize."

---

Self-compiled notes from official documentation and hands-on practice.
