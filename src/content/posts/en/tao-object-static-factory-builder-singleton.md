---
title: "Creating objects properly: static factories, builders, singletons and why \"only one instance\" keeps breaking"
description: "A constructor makes the caller decide parameter order, whether a new object is created and which concrete class it is. When to move those decisions into a static factory, a builder or a container; what scope a singleton really has and four ways to break one; needless objects, obsolete references, Cleaner instead of finalize; how to review AI-written builders and singletons."
date: 2026-11-19
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [static-factory, builder-pattern, singleton, object-creation, effective-java]
---

:::summary
```mermaid
flowchart TD
  Q["Who decides how<br/>an object is created?"] --> C["The caller:<br/>constructor"]
  Q --> K["The class itself:<br/>static factory, builder"]
  Q --> D["The container:<br/>Spring bean"]
  Q --> S["Shared infrastructure:<br/>DB sequence, distributed lock"]
```

- A constructor makes the caller match parameters by position, always get a new object, and always get one concrete class.
- Static factories (`of`, `from`, `valueOf`) have names and may return a cached object or a hidden subclass.
- A builder fits many optional parameters with cross-field rules: validation lives in one place, `build()`.
- "Only one instance" always has a scope: per ClassLoader, per container, or per cluster; several pods mean several JVMs.
- Needless objects only matter on hot paths; the real leak is obsolete references; release resources with try-with-resources, not `finalize`.

**Read on if:** your service has a hand-written `getInstance()`, a constructor with four parameters of the same type, or you're about to review a builder an AI generated.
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

## 1. The real problem

`OrderNumberGenerator` is a hand-written singleton holding an `AtomicLong` loaded from `max(order_no)` at startup. The service scales from 1 to 3 pods; on day one there are 37 pairs of orders with the same number and payment reconciliation is off. Not a line of code changed, and the tests are still green.

## 2. Why it happens

**Key idea:** every object creation hides five decisions; a constructor hands almost all of them to the caller, and nobody says what scope "only one" has.

```mermaid
flowchart LR
  CL["static field:<br/>one per ClassLoader"] --> CT["singleton bean:<br/>one per container"]
  CT --> J["one per JVM, per pod"]
  J --> CU["whole cluster:<br/>DB sequence"]
```

| Decision | The constructor's answer | Bug when ignored |
| --- | --- | --- |
| What each parameter means | by position | swapping `adults` and `children` still compiles |
| Whether a new object is needed | always new | boxing in a loop: `Long sum` 302 ms vs 54 ms |
| Which concrete class | fixed when written | can't swap the implementation without changing callers |
| How many instances, in what scope | no answer | the singleton gets duplicated: reflection, serialization, more pods |
| When to clean up | no destructor | relying on `finalize`, or forgetting to `null` out |

Real backend code creates objects with plenty besides constructors: `List.of`, `Instant.now()`, DTO builders, beans. And it isn't Java-specific. Go has no constructors; the convention is `NewX` functions plus `sync.Once` for one-time initialization. Kotlin and Python have named arguments, so they need builders less. Node.js caches modules, so a module is a singleton per process, and breaks the same way once you run several processes.

## 3. Mental model

**Key idea:** move each decision to whoever knows best: the class knows its rules, the container knows lifecycles, the database knows "unique across the cluster".

| How to create | Use when | Don't use when |
| --- | --- | --- |
| Constructor | a few parameters of different types with clear meaning; a framework needs it (JPA, Jackson) | many parameters of the same type, you need names |
| Static factory | you need a name, caching, a hidden subclass, an `Optional` result | the class is designed for inheritance |
| Builder | about four or more parameters, many optional, cross-field rules | a record with 2–4 obvious fields |
| Spring bean (singleton scope) | you have Spring and want injection and mocks in tests | "unique" must hold across several pods |
| One-constant enum, holder idiom | outside a container: immutable lookup tables, formatters | it has dependencies you need to swap in tests |
| DB sequence, distributed lock | unique across the cluster: order numbers, invoice numbers | the value only needs to be unique within one process |

Two rules go with it. Created objects should be immutable (see [immutable objects](/en/posts/bat-bien-equals-hashcode-va-final)). Anything with state shared between threads must be thread-safe, whether it's a bean or a hand-written singleton. The basics of constructors and `static` are in [classes, constructors and static](/en/posts/lap-trinh-huong-doi-tuong).

## 4. In Java

**Key idea:** four short patterns cover most backend code; every detail, experiment and solution sits in the folds below.

```java
// Static factory: has a name, returns an existing object
public static Money of(BigDecimal amount, String currency) {
    if (amount.signum() == 0 && currency.equals("VND")) return ZERO_VND;
    return new Money(amount, currency);
}

// Builder: required in builder(...), optional by name, validated in build()
FlightSearch search = FlightSearch.builder("HAN", "DAD", LocalDate.of(2026, 12, 20))
        .returnOn(LocalDate.of(2026, 12, 24))
        .adults(2).children(1)
        .build();

// Outside Spring: a one-constant enum; the JVM blocks reflection and serialization
public enum Slugger { INSTANCE; /* methods */ }

// In Spring: one bean per container, injected through the constructor
@Component class OrderNumbers { /* calls a DB sequence, keeps no counter in memory */ }

// Releasing resources: try-with-resources, not finalize()
try (var reader = Files.newBufferedReader(path)) { /* read */ }
```

Other languages: Go uses `NewX` and `sync.Once`; C# has `Lazy<T>` and the DI container built into ASP.NET Core; Node.js relies on the module cache. The experiments in this post ran on JDK 21.

::::deep[Static factories: four advantages, naming conventions, vs constructors]
A `static` method that returns an instance: it has a name, needn't create a new object, and may return any subtype.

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

**The four advantages in detail; static factory or constructor**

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

::::deep[Builders: telescoping constructors, JavaBeans, Lombok and records]
From about four parameters, many optional: required ones go into the builder's creation, optional ones through named methods, and `build()` checks the rules before creating an immutable object.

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

**Nested builders, Lombok and records**

A builder is usually a static nested class of the class it builds (why: [nested classes](/en/posts/nested-class-va-lambda)). With Lombok, the rules still have to be written by hand (in the constructor or a customized `build()`).

A record gives you the canonical constructor, `equals`, `hashCode` and `toString`; validation goes in the compact constructor. A builder pays off when there are many optional parameters or the object is assembled step by step (from query parameters, from several sources). Records and compact-constructor validation are in [Java 17, 21 and 25](/en/posts/java-17-21-record-sealed-pattern-matching).
::::

::::deep[Utility classes: a private constructor that throws AssertionError]
A class with only `static` methods (like `Collections`, `Objects`) gets a `private` constructor that throws `AssertionError`; `abstract` is wrong because it can still be subclassed.

```java
public final class Slugs {
    private Slugs() { throw new AssertionError("utility class"); }   // also blocks reflection from inside the class
    public static String of(String title) {
        return title.toLowerCase(Locale.ROOT).trim().replaceAll("[^a-z0-9]+", "-");
    }
}
```

Logic with state or that must be mocked in tests (calling APIs, reading the system clock) should be an injected bean, not `static`.

**When not to write a utility class**

Marking it `abstract` also wrongly suggests it was designed for inheritance. An injectable `Clock` beats `LocalDate.now()` scattered through the code (see [dates and times in the backend](/en/posts/datetime-timezone-cho-backend)).
::::

::::deep[Five ways to write a singleton, the holder idiom and Spring beans]
In Spring, use a singleton-scoped bean; outside a container, choose between `static final` (eager), the holder idiom (lazy, lock-free) and a one-constant enum (reflection- and serialization-proof).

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

**Holder idiom, DCL, and hand-written singleton vs Spring bean**

The holder idiom: the nested `Holder` class is only initialized when `get()` is first called, and the JVM guarantees class initialization runs exactly once under a lock (see [a class's life](/en/posts/jvm-vung-nho-va-classloader)).

Double-checked locking and why it breaks without `volatile` are in [race conditions, volatile and deadlocks](/en/posts/race-condition-volatile-deadlock); the full enum singleton is in [enums in production](/en/posts/enum-trong-database-va-api).

:::tradeoff[Hand-written singleton or Spring bean]{level=mid}
- **Static singleton** (`getInstance()`): global state, called directly everywhere so hard to replace with a fake in tests, dependencies hidden (not visible in a constructor). Fits things with no dependencies that never need replacing: immutable lookup tables, formatters.
- **Singleton-scoped bean**: one instance per container, injected through constructors so it's visible and mockable, and the container manages its lifecycle (`@PostConstruct`, shutdown). Note: a Spring "singleton" is one instance **per container and per bean definition**, not per JVM; two `ApplicationContext`s mean two instances.
- Both are shared across threads: mutable fields must be thread-safe or absent.
:::
::::

::::deep[Four ways to break a singleton and how to resist]
"`private` constructor + `static` field" only blocks `new` from outside; an enum resists the first three because the JVM itself refuses.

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

**Why a flag isn't enough and an enum is stronger**

`SafeRegistry` throws when its constructor runs a second time. But anyone with reflection can also reset the `created` flag to `false` and call it again, or use `sun.misc.Unsafe.allocateInstance` to create an object without running the constructor. Defensive code stops accidental misuse, not a determined caller with full access to the JVM.

An enum is stronger because the JVM itself refuses: `Constructor.newInstance` on an enum throws `IllegalArgumentException`, and deserializing an enum always looks up the existing constant by name. If "only one instance" is a real business requirement (say, a sequence-number generator), don't put it in an object inside one JVM; a service running several pods has several JVMs anyway.
::::

::::deep[Experiment: break and then fix a singleton, full code]
**Task:** write a `Registry` singleton (`private static final INSTANCE`, `private` constructor, `implements Serializable, Cloneable`). Show that reflection, serialization and clone each produce a second instance. Then write a `SafeRegistry` that blocks all three and compare it with an enum.

**Code and output**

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

Two subtle points: an exception from a constructor called through reflection is wrapped in `InvocationTargetException`; and `readResolve` must return `Object`, `private` is enough (`@Serial` lets the compiler check the signature). The last line of defence is still the enum, as the pitfall in the "Four ways to break a singleton" fold explains.
::::

::::deep[Needless objects, object pools and obsolete references]
Creating objects in Java is cheap (TLABs, generational GC), so only worry on hot paths; forgetting to drop references is the real memory leak.

| Worth fixing | Fix |
| --- | --- |
| Boxing in a loop: 200 million numbers, `Long sum` 302 ms, `long sum` 54 ms (JDK 21) | Primitives, primitive streams (`mapToLong`) |
| `Pattern.compile`, `ObjectMapper` rebuilt every time | Build once, keep it in a `static final` field or a bean |
| `new String("x")`, `new Boolean(true)` | Literals and `valueOf` |

:::pitfall[A self-managed array that doesn't null out dropped elements leaks memory]{level=mid}
A hand-written stack must set `items[size] = null` on pop, or the GC can't reclaim the object.
:::

**Needless objects, object pools, and a hand-written stack that leaks**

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

::::deep[Destroying and copying objects: try-with-resources, Cleaner, copy constructors]
Close off-heap resources with try-with-resources; a `Cleaner` is only a safety net; copy with a copy constructor, not `clone()`.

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

**Why to drop finalize and clone**

- Off-heap resources: files, sockets, connections, locks. try-with-resources details in [exceptions in Java](/en/posts/exception-trong-java).
- **`finalize()`**: no idea when (or whether) it runs, runs on an unknown thread, keeps the object alive for an extra GC cycle, and used to be a security hole (finalizer attacks).
- **`Cleaner`** registers a cleanup action that runs once the object is unreachable; use it in a class wrapping a native resource, not as a substitute for `close()`.
- `Cloneable` is a marker interface with no `clone` method; `Object.clone()` is `protected`, returns `Object`, throws a checked exception; reference fields still point at the same objects. A `final` field pointing at a mutable object can't be deep-copied inside `clone()`. Subclasses must remember to call `super.clone()`.
- Acceptable exception: `array.clone()` for arrays (fast, correct, shallow per element). Immutable classes need no copying at all.
::::

::::deep[Status in November 2026: finalization and lazy constants]
**Finalization.** `finalize()` has been deprecated for removal since JDK 18 (JEP 421) but is still enabled by default. The `--finalization=disabled` flag (since JDK 18) turns finalizers off completely, so you can test whether your application still depends on them. JDK 27 removes the empty `ThreadPoolExecutor.finalize()` method, so subclasses calling `super.finalize()` may fail to compile. The replacements are still try-with-resources and `Cleaner` (JDK 9).

**Lazy constants.** The JDK is trialling an API for lazily initialised values that the JVM still treats as constants. It started as Stable Values (JEP 502, preview in JDK 25). It was renamed Lazy Constants (JEP 526, second preview in JDK 26), then previewed a third time in JDK 27 (JEP 531).

Usage: `LazyConstant.of(() -> Logger.create(...))` and then `.get()`. The JEP analyses the holder idiom and double-checked locking as today's techniques, with the drawbacks of each. Because it's still a preview (it needs `--enable-preview` and the API may change), production code today still uses the holder idiom or a bean.
::::

::::deep[References]
Checked 27/11/2026:

- [JEP 421: Deprecate Finalization for Removal](https://openjdk.org/jeps/421) (JDK 18; `--finalization=disabled`; `Cleaner` since Java 9).
- [Inside Java: JDK 27 removes `ThreadPoolExecutor.finalize()`](https://inside.java/2026/02/10/quality-heads-up/).
- [JEP 502: Stable Values (Preview)](https://openjdk.org/jeps/502) (JDK 25), [JEP 526: Lazy Constants (Second Preview)](https://openjdk.org/jeps/526) (JDK 26), [JEP 531: Lazy Constants (Third Preview)](https://openjdk.org/jeps/531) (JDK 27).
- [Spring Framework: singleton scope](https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html#beans-factory-scopes-singleton): "per-container and per-bean", unlike the GoF singleton's "one per ClassLoader".
- [`Integer.valueOf`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Integer.html#valueOf(int)): always caches -128 to 127.
- [PostgreSQL: sequence functions](https://www.postgresql.org/docs/current/functions-sequence.html): a value from `nextval` is never reclaimed, even if the transaction aborts, so sequences have gaps.
- [JLS 25 §12.4.2](https://docs.oracle.com/javase/specs/jls/se25/html/jls-12.html#jls-12.4.2): class initialization is locked and runs exactly once (the basis of the holder idiom).
::::

## 5. Working with AI

**Key idea:** AI writes textbook builders and singletons; what it tends to miss is the defensive copy, the cross-field rules and the scope of "only one".

**Hand to the AI:** generating builders plus tests for every rule, turning many-parameter constructors into records or builders, finding every `getInstance()`, stateful `static` field and `finalize()` in the repo.

**Check yourself in AI-written code:**

- [ ] `build()` copies every collection (`List.copyOf`); reusing the builder doesn't change objects already built.
- [ ] Cross-field rules live in `build()` or the compact constructor, not just in Lombok's `@Builder`.
- [ ] No hand-written singleton when Spring is present; singleton beans hold no per-request state.
- [ ] Anything unique across the cluster (order numbers, invoice numbers) comes from the database or a distributed lock, not an in-memory counter.
- [ ] No `ObjectMapper` or `Pattern` created per request; no hand-rolled object pool for lightweight objects.
- [ ] No new `finalize()` or `clone()`; resources are closed with try-with-resources.

**Sample prompt:**

```text
Here is the FlightSearch class and its builder; the service runs on 3 pods.
1. List every field that can still change after build() returns.
2. List the cross-field rules and where each one is checked.
3. Is anything "only one"? State its real scope (ClassLoader, container, JVM, cluster).
4. Write a JUnit test that reuses one builder for two builds; it must fail if any field is shared.
Don't change the code until I've reviewed the lists above.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: review an AI-written builder, decide where "unique" lives, read a leak incident.

### Exercise 1: Review an AI-written builder

The AI says: "`FlightSearch` is immutable, and the builder can be reused for several searches". Find the bug, write a test that proves it, fix it.

```java
private FlightSearch(Builder b) {
    this.from = b.from; this.to = b.to; this.adults = b.adults;
    this.airlines = b.airlines;                      // <- look closely
}
public static final class Builder {
    private final List<String> airlines = new ArrayList<>();
    public Builder airline(String code) { airlines.add(code); return this; }
    public FlightSearch build() {
        if (adults < 1) throw new IllegalArgumentException("adults >= 1");
        return new FlightSearch(this);
    }
}
```

::::deep[Solution to Exercise 1]
The main bug: the object and the builder share one `ArrayList`. Reuse the builder and the object already built changes too, so `FlightSearch` isn't immutable at all.

```java
var b = FlightSearch.builder("HAN", "SGN", d).airline("VN");
FlightSearch first = b.build();
b.airline("VJ");
assertEquals(List.of("VN"), first.airlines());   // fails: [VN, VJ]
```

Fix: `this.airlines = List.copyOf(b.airlines)`. The second bug: `build()` only checks `adults` and misses the cross-field rules (`from == to`, return before departure, more than 2 children per adult). The full correct version:

**Task:** write an immutable `FlightSearch` with a builder: required `from`, `to`, `departDate`; optional `returnDate`, `adults` (default 1), `children` (default 0), `cabin` (default `ECONOMY`), a list of airlines. `build()` must reject: `from == to`, a return date before departure, `adults < 1`, total passengers outside 1..9, more than 2 children per adult, and report **all** errors at once.

**Original task and solution**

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

### Exercise 2: Decide where order numbers come from

Back to section 1. The AI offers two options: **(A)** keep the singleton, rewritten with the holder idiom and an `AtomicLong` loaded from `max(order_no)`; **(B)** a Spring bean calling PostgreSQL's `nextval('order_no_seq')`. Choose for a 3-pod service, explain, and say when A is still acceptable.

::::deep[Solution to Exercise 2]
Pick **B**. A fixes a bug that doesn't exist (initialization was already thread-safe) and ignores the real one: each pod is a JVM with its own `AtomicLong`, all three load the same `max` and increment from there. A database sequence is the source of "unique across the cluster"; the bean only wraps the call, so it can be injected and mocked.

A is acceptable with a single process (a batch job, a CLI), or when each node has its own identifier baked into the number (Snowflake style: time + node id + counter). B costs one database round-trip per number. Sequences that hand out blocks (`CACHE`, `INCREMENT BY`) cut that cost. Sequences don't guarantee contiguity (a rollback loses numbers too), so don't use them where the law demands gap-free invoice numbers.
::::

### Exercise 3: Read an incident

An event-processing worker's heap grows a steady 200 MB per hour until `OutOfMemoryError`. Heap dump: 1.2 million `OrderEvent` objects held by an `Object[]` inside a hand-written `EventBuffer`, while the `buffer.size()` metric is always below 50. Diagnose, say what you do in the next 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- **Diagnosis:** obsolete references. `EventBuffer` manages its own array: taking an element out only decrements `size` without nulling the old slot, so the GC still sees every processed event as reachable. A small `size()` says nothing about how many array slots still hold objects.
- **15 minutes:** keep the heap dump as evidence, restart the worker (temporarily with more heap if needed) to save the queue; confirm with "path to GC roots" in the heap dump.
- **Root fix:** set `items[size] = null` after removal, or better, replace it with the JDK's `ArrayDeque` (which already does this). Add a test that counts still-reachable objects via `WeakReference` after draining. Reading heap dumps is covered in [garbage collectors and OOM](/en/posts/garbage-collector-g1-zgc-va-oom).
::::

## Remember

- [ ] Name the five hidden decisions in object creation and where each one belongs.
- [ ] Static factories: a name, cached objects, hidden subclasses; follow the naming conventions (`of`, `from`, `valueOf`).
- [ ] Builders for many optional parameters; validate rules in `build()`; a record with a few fields doesn't need one.
- [ ] Utility classes: a `private` constructor that throws `AssertionError`.
- [ ] In Spring a singleton is a bean; outside Spring use the holder idiom or an enum; "unique across the cluster" belongs to the database.
- [ ] Four ways to break a singleton: reflection, serialization, clone, multiple ClassLoaders.
- [ ] No `finalize`, no `clone`: use try-with-resources and copy constructors.
- [ ] Review AI-written builders and singletons with the checklist in section 5: defensive copies, rules, scope.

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
