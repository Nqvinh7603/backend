---
title: "Nested classes and lambdas: hidden outer references, effectively final, and which kind to pick"
description: "Why a tiny listener keeps a 50 MB object from ever being collected: a closure holds what it uses. Two questions for choosing between static nested, inner, anonymous classes, lambdas and records; why lambdas only read effectively final locals; how to review AI-written callbacks and listeners."
date: 2026-11-17
area: oop-design
level: mid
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

- Every callback carries what it uses; inner classes, anonymous classes and lambdas that use `this` strongly reference the outer object.
- Put such a callback somewhere long-lived (a static event bus, an executor, a cache) and the outer object is never collected.
- Default to static nested, builders are always static; immutable data is a record; a single function is a lambda.
- Lambdas only read effectively final locals because they get a copy of the value; `this` in a lambda is the enclosing class.
- Reviewing AI code: which callback holds `this`, what it outlives, and who unsubscribes it.

**Read on if:** your service registers listeners, schedules tasks or caches lambdas, or its heap after GC keeps creeping up.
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

## 1. The real problem

Each `ReportJob` holds a 50 MB buffer and registers an event-counting listener on a static event bus. Every job finishes, yet by job 100 a service running with `-Xmx512m` dies with `OutOfMemoryError`. The heap dump shows: `EventBus.LISTENERS -> OnPriceChanged.this$0 -> ReportJob`.

## 2. Why a small callback keeps a big object alive

**Key idea:** a callback is a closure: a function that carries the context it uses. However long the holder of the closure lives, everything the closure touches lives that long too, the enclosing object included.

```mermaid
flowchart LR
  R["GC root:<br/>static field, running thread"] --> H["Long-lived holder:<br/>event bus, executor, cache"]
  H --> C["Closure:<br/>listener, callback, task"]
  C -->|"uses this or a field"| O["Enclosing object"]
  O --> D["The big data it holds"]
```

The GC only reclaims objects no GC root can reach, so a leak here is a forgotten reference.

| Language | What a closure holds | Typical leak |
| --- | --- | --- |
| Java | inner, anonymous classes: the outer instance; lambdas: `this` if they use a field or method | a listener on a static event bus, a periodic task never cancelled |
| JavaScript, Node.js | every variable in scope it uses | `addEventListener`, `setInterval` never removed |
| C# | `this` and captured variables | `event += handler` with no `-=` |
| Go | captured variables, by reference | a goroutine waiting on a channel that never closes |

Go, JavaScript and C# capture **the variable itself**; Java captures **a copy of the value**, so it forbids reassigning a captured local: the effectively final rule.

## 3. Mental model

**Key idea:** before declaring a helper type or passing a function along, ask two questions: does it need the enclosing object, and will it outlive that object?

If it doesn't need the outer, don't hold the outer; if it outlives the outer, it needs a way to unsubscribe.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Static nested class | a helper type with state that doesn't need the outer (builder, node, helper DTO) | it must read the state of a specific outer instance |
| Inner class | the helper only makes sense tied to the outer (iterator, view) | it gets stored somewhere that outlives the outer |
| Lambda, method reference | a single function of a functional interface | you need own state, several methods, or `this` meaning the handler itself |
| Anonymous class | extending a class (abstract included), multi-method interfaces, own fields | it's just a function: use a lambda |
| Local class | a named helper used several times in one method | a lambda or local record does the job |
| Nested record | immutable data compared by value | objects with changing state |
| Sealed interface + records | a fixed set of cases, each with its own data | variants that other people extend |

## 4. In Java

**Key idea:** the compiler adds a hidden `this$0` field to an inner class that uses its outer; fixing the leak means giving the listener only what it needs and always unsubscribing.

```java
class ReportJob implements AutoCloseable {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private final AtomicInteger handled = new AtomicInteger();
    private Runnable unsubscribe;

    // Bug: a non-static class OnPriceChanged uses an outer field, so it has this$0 -> ReportJob
    // Fix: static nested, taking only the counter it needs
    static final class OnPriceChanged implements Consumer<String> {
        private final AtomicInteger counter;
        OnPriceChanged(AtomicInteger counter) { this.counter = counter; }
        @Override public void accept(String event) { counter.incrementAndGet(); }
    }

    void start() { unsubscribe = EventBus.subscribe(new OnPriceChanged(handled)); }

    @Override public void close() { if (unsubscribe != null) unsubscribe.run(); }
}
```

Switching the listener to the lambda `e -> handled++` doesn't help, since that lambda still captures `this`. Other languages: C# removes handlers with `-=`; Node.js calls `removeEventListener`; Go cancels a `context`. The order code in Exercise 2, the leak demo and the `this` demo in this post were run on JDK 21.

::::deep[The old introduction and the picture]
Picking the wrong kind of nested class has real consequences: an inner class registered as a listener can pin a 50 MB object in memory forever. The exercises include Lab 07 (now Exercise 2) with a complete solution; you don't need [part 1](/en/posts/enum-va-nested-class) first, since the `OrderStatus` enum is written out in full here. All code targets Java 21.

Picture it: an inner class is a child holding a parent's hand (the outer): while someone holds the child, the parent can't leave either.
::::

::::deep[The four kinds of nested class: full table, static nested, inner, local, anonymous]
They differ in two ways: whether they're tied to an outer instance, and where they can be used.

| Kind | Tied to an outer instance | Typical use |
| --- | --- | --- |
| Static nested | No | Builders, data-structure nodes, helper DTOs |
| Inner | Yes (`Outer.this`) | Iterators, views over outer data |
| Local | Yes, in a non-static context | A helper used several times in one method |
| Anonymous | Yes, in a non-static context | Implementing an interface/class once |

Nested records, enums and interfaces (including ones declared inside methods, since Java 16) are **implicitly static**.

```mermaid
flowchart TD
  A["I need a helper type for this class"] --> B{"Just a function of a single-method interface?"}
  B -->|Yes| L["Lambda or method reference"]
  B -->|No| C{"Needs state of a specific outer instance?"}
  C -->|No| D{"Immutable data?"}
  D -->|Yes| R["Nested record (implicitly static)"]
  D -->|No| S["Static nested class"]
  C -->|Yes| E{"Used only inside one method?"}
  E -->|No| I["Inner class"]
  E -->|"Yes, once"| AN["Anonymous class"]
  E -->|"Yes, several times"| LC["Local class"]
```

**The full table of the four kinds**

| Kind | Declared where | Tied to an outer instance | Can access | Typical use |
| --- | --- | --- | --- | --- |
| Static nested class | In the class body, with `static` | No | Outer's static members (including `private`) | Builders, data-structure nodes, helper DTOs |
| Inner class | In the class body, without `static` | Yes (`Outer.this`) | All members of the outer instance | Collection iterators, views over outer data |
| Local class | In a method/block, named | Yes, in a non-static context | Outer plus effectively final locals | A helper used several times in one method |
| Anonymous class | Inline in a `new` expression, unnamed | Yes, in a non-static context | Same as local classes | Implementing an interface/class once |

**1.1. Static nested classes**

A top-level class living in another class's namespace: no outer instance, yet it can access the outer's `private` members (and vice versa).

```java
public final class HttpCall {
    private final String url;
    private final String method;
    private final Map<String, String> headers;
    private final Duration timeout;

    private HttpCall(Builder b) {
        this.url = b.url;
        this.method = b.method;
        this.headers = Map.copyOf(b.headers);
        this.timeout = b.timeout;
    }

    public static Builder to(String url) { return new Builder(url); }

    public static final class Builder {
        private final String url;
        private String method = "GET";
        private final Map<String, String> headers = new LinkedHashMap<>();
        private Duration timeout = Duration.ofSeconds(5);

        private Builder(String url) { this.url = Objects.requireNonNull(url, "url"); }

        public Builder method(String method) { this.method = method; return this; }
        public Builder header(String name, String value) { headers.put(name, value); return this; }
        public Builder timeout(Duration timeout) { this.timeout = timeout; return this; }
        public HttpCall build() { return new HttpCall(this); }
    }
}

HttpCall call = HttpCall.to("https://api.example.com/orders")
        .method("POST")
        .header("Content-Type", "application/json")
        .build();
```

The builder must be static because while you use it no `HttpCall` exists yet to be the outer. Other JDK examples: `HashMap.Node`, `Map.Entry`, `AbstractMap.SimpleEntry`.

**1.2. Inner classes and the hidden outer reference**

You need an outer object to create an inner one, and it uses the outer's fields as its own; the price is a strong reference to the outer.

```java
public class Playlist {
    private final List<String> songs = new ArrayList<>();
    private int version;

    public class Cursor {
        private int index;
        private final int expectedVersion = version;   // reads the outer's field

        public String next() {
            if (version != expectedVersion) throw new ConcurrentModificationException();
            return songs.get(index++);                 // same as Playlist.this.songs
        }
    }
}

Playlist playlist = new Playlist();
Playlist.Cursor cursor = playlist.new Cursor();        // outer.new Inner() syntax
```

The compiler adds a hidden field `final Playlist this$0` and a hidden constructor parameter. Use an inner class when a helper only makes sense attached to its main object, like `ArrayList.Itr` behind `ArrayList.iterator()`.

:::pitfall[Inner classes and lambdas hold a hidden reference to the outer object and can leak memory]{level=senior}
Put inner classes, anonymous classes or lambdas that use `this`/a field somewhere long-lived (a static event bus, a never-ending executor, a cache entry) and the outer, with everything it holds, is never garbage-collected.

Experiment: a `ReportJob` with a 50 MB buffer registers an inner listener doing `handled++`; 100 jobs with `-Xmx512m` end in `OutOfMemoryError`. Heap dump: `EventBus.LISTENERS -> OnPriceChanged.this$0 -> ReportJob`. Fix: a static nested listener that receives only what it needs (an `AtomicInteger`), and always unsubscribe.
:::

**JDK 18 drops `this$0` when the outer is unused, and the Serializable exception**

Since Java 16 (JEP 395), inner classes may declare static members, nested records included; before that only constant variables were allowed.

:::til[Since JDK 18, javac drops `this$0` when the inner class doesn't use the outer]{level=senior}
Before JDK 18, every inner class and anonymous class in a non-static context had a `this$0` field, used or not. Since JDK 18 (JDK-8271623), javac keeps it only when the class body actually uses the outer instance; the exception is `Serializable` classes, which always keep it.

Check with `Inner.class.getDeclaredFields()`: an empty inner class has no `this$0`, but as soon as the body reads one outer field, it appears. So an anonymous `HashMap` (which is Serializable) in a non-static method always holds the outer object. Don't rely on this optimization to avoid leaks; static nested is still the default.
:::

**1.3. Local classes**

Declared inside a method or block, named, usable only in that scope; it can read the outer's fields and **effectively final** locals (assigned exactly once).

```java
void exportReport(List<Order> orders, String tenant) {
    class Row {
        final String id;
        final String amount;
        Row(Order o) {
            this.id = tenant + "-" + o.id();            // uses a local variable of the method
            this.amount = o.total().toPlainString();
        }
        String toCsv() { return id + "," + amount; }
    }
    orders.stream().map(Row::new).map(Row::toCsv).forEach(System.out::println);
}
```

Rare in modern code because lambdas or **local records** cover most cases. Local records, enums and interfaces (Java 16+) are implicitly static, so they **cannot** read local variables or `this` of the enclosing method.

**Local records can't read local variables**

For example, `record R(int v) { String show() { return prefix + v; } }` with `prefix` being a local variable is a compile error. Pass the value in as a record component instead.

**1.4. Anonymous classes**

Declared and instantiated in one expression, unnamed; it implements an interface or extends a class (including abstract), and can have fields and several methods.

```java
Comparator<Order> byTotalDesc = new Comparator<>() {
    @Override
    public int compare(Order a, Order b) {
        return b.total().compareTo(a.total());
    }
};
```

Lambdas replace them almost entirely for single-abstract-method interfaces. Anonymous classes still fit when you extend an abstract class, implement a multi-method interface, or keep state.

:::pitfall[Double brace initialization creates an anonymous subclass that holds the outer object]{level=mid}
`new HashMap<>() {{ put("a", 1); }}` is an **anonymous subclass** of `HashMap`; every use site produces a new class (`Outer$1`, `Outer$2`...). Because `HashMap` is `Serializable`, in a non-static method it always carries `this$0`, even on JDK 18+.

Use `Map.of(...)`, `List.of(...)` (immutable), or create the map and `put` normally.
:::

**Anonymous classes before Java 8, and double braces**

- Before Java 8, anonymous classes were the only way to pass "a function" around.
- Double brace is an anonymous subclass with an instance initializer; `getClass()` is no longer `HashMap`. Return that map or cache it and you keep the outer alive.
::::

::::deep[Effectively final: why lambdas only read locals assigned once]
A lambda may run after the method returns, on another thread, so the compiler **copies the local's value** into it; allow reassignment and copy and original diverge, so Java forbids it.

```java
int count = 0;
Runnable r = () -> count++;   // error: local variables referenced from a lambda expression
                              //        must be final or effectively final
```

The rule covers lambdas, anonymous classes and local classes, and only **local variables**: fields can be read and written freely because the lambda captures `this`, not a copy of the field ([Java basics part 2](/en/posts/java-co-ban-phan-2)).

:::pitfall[Working around effectively final with a one-element array or `AtomicInteger` is usually a design smell]{level=mid}
`int[] counter = {0}; list.forEach(x -> counter[0]++);` compiles but smuggles shared mutable state into the lambda: with `parallelStream()` or an executor, `counter[0]++` is a race condition, wrong with no error.

With streams, use `count()`, `sum()`, `reduce`, `Collectors.groupingBy(..., counting())`. For a counter shared across threads, use `AtomicInteger`/`LongAdder` deliberately ([threads and concurrency post](/en/posts/race-condition-volatile-deadlock)).
:::

**Where the copy lives**

Local variables live on the method's stack; the copy lives in the lambda object (as a field or hidden parameter). The array trick compiles because `counter` is never reassigned, only the array contents change; `AtomicInteger` shouldn't be a trick to satisfy the compiler.
::::

::::deep[Anonymous classes vs lambdas: `this`, target type, compilation, serialization]
A lambda isn't "short syntax for an anonymous class": they differ in `this`, target type, state and how the JVM runs them.

| Aspect | Anonymous class | Lambda |
| --- | --- | --- |
| `this` | The anonymous class instance itself | The enclosing class instance (lexical scope) |
| Target | Any interface or class (including abstract) | Functional interfaces only (one abstract method) |
| State, multiple methods | Fields, several methods, initializers | No fields of its own |
| Holds the outer | Whenever it uses the outer (and always if Serializable) | Only if the body uses `this`, a field or an instance method |

```java
class Demo {
    void run() {
        Runnable anon = new Runnable() {
            public void run() { System.out.println(this.getClass().getName()); }   // Demo$1
        };
        Runnable lambda = () -> System.out.println(this.getClass().getName());     // Demo
        anon.run();
        lambda.run();
    }
}
```

:::tradeoff[Anonymous class or lambda]{level=mid}
- **Lambda**: the default for functional interfaces; `this` is the enclosing class, no extra class file.
- **Anonymous class**: extending an (abstract) class, a multi-abstract-method interface, own fields, or `this` as the handler (`bus.unsubscribe(this)`).
- **Method reference** (`Order::total`, `this::handle`): when the lambda just calls one existing method.
:::

**Variable scope, compilation, instances, serialization and performance**

| Aspect | Anonymous class | Lambda |
| --- | --- | --- |
| Variable scope | New scope, may redeclare (shadow) outer names | Same scope as the enclosing method; redeclaring a name is an error |
| Compilation | A separate `.class` file (`Outer$1.class`) per declaration site | The body becomes a private method of the enclosing class; the actual class is spun at runtime via `invokedynamic` + `LambdaMetafactory` |
| Instances | A new object every time the expression runs | A non-capturing lambda is typically reused as one instance (a HotSpot implementation detail, not specified); a capturing lambda creates a new object |
| Serialization | Serializable if the supertype is, dragging the outer object along | Only if the target type is Serializable (`(Runnable & Serializable) () -> ...`); the serialized form depends on compiler-generated method names, very brittle, avoid it |

Performance: an anonymous class costs loading a separate class per declaration site; an application with thousands of them shows it in startup time and metaspace. A lambda costs one `invokedynamic` bootstrap the first time it runs, and is cheap afterwards. In normal business code the difference isn't a reason to choose; choose by semantics.

- A lambda captures no outer unless it uses it; an anonymous class fits a counter belonging to the handler or self-unsubscribing. Method references are even easier to read than lambdas. Once logic grows beyond a few lines, extract a named method, or a separate class you can test on its own.
- Functional interfaces, method references and how lambdas run inside a lazy stream pipeline are in the [lambdas and Stream API post](/en/posts/lambda-va-stream-api).
::::

::::deep[Records and sealed interfaces instead of nested classes]
Many older nested classes are just "bags of data" (`private final` fields, a constructor, getters, `equals`/`hashCode`); since Java 16, that's a **record**'s job.

```java
public class PricingService {
    // Replaces a 30-line static nested class
    record Quote(String sku, BigDecimal unitPrice, int quantity) {
        Quote {
            if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        }
        BigDecimal total() { return unitPrice.multiply(BigDecimal.valueOf(quantity)); }
    }
}
```

| You need | Use |
| --- | --- |
| Immutable data compared by value | a **record** (nested if only this class uses it, or a local record) |
| A fixed set of values with the same shape | an **enum** |
| A fixed set of cases, each carrying its own data | a **sealed interface + records** |
| A stateful object with behavior, independent of any outer instance | a **static nested class** (or top-level if widely used) |
| A helper tightly bound to one outer instance (iterator, view) | an **inner class** |
| A function passed once | a **lambda** or method reference |
::::

::::deep[A builder as a static nested class, with validation]
Task: write an immutable class describing an HTTP call (url required, method defaulting to GET, headers, timeout defaulting to 5 seconds) with a builder. The builder must reject non-positive timeouts and GET requests that declare a `Content-Type`.

Take `HttpCall` from the static nested part of the four-kinds fold and add validation to the builder. Check individual parameters in the setters (fail early and clearly), and cross-field constraints in `build()`.

```java
public Builder timeout(Duration timeout) {
    if (timeout.isNegative() || timeout.isZero()) throw new IllegalArgumentException("timeout must be > 0");
    this.timeout = timeout;
    return this;
}

public HttpCall build() {
    if (method.equals("GET") && headers.containsKey("Content-Type")) {
        throw new IllegalStateException("GET request should not declare a body type");
    }
    return new HttpCall(this);
}
```

Why static: the builder exists before any `HttpCall`, so there can't be an outer instance. The `HttpCall(Builder)` constructor is `private`, callable only from the builder (nested classes can access the outer's private members). `Map.copyOf` in the constructor ensures that modifying the builder after `build()` doesn't change the object already built.
::::

::::deep[Java 22 and later: `_` for unused lambda parameters]
JEP 456 (Unnamed Variables & Patterns) is final since JDK 22: an unused lambda parameter is written `_`, for example `map.forEach((_, value) -> total.add(value))`. The compiler forbids reading `_`, so readers (and AIs) know the parameter is ignored on purpose. On JDK 21 the syntax is preview-only (`--enable-preview`).
::::

## 5. Working with AI

**Key idea:** AI turns anonymous classes into lambdas and nested classes into records very quickly, but rarely asks how long the callback lives; that question is yours.

**Hand to the AI:** converting anonymous classes to lambdas, turning "bags of data" into records, writing builders, summarising the "path to GC roots" from a heap dump report.

**Check in AI-written code:**

- [ ] Every listener, callback or periodic task registered on something long-lived (event bus, executor, cache) has a way out (`close()`, `@PreDestroy`, `ScheduledFuture.cancel`).
- [ ] Callbacks stored somewhere long-lived don't use `this`, fields or instance methods; they capture only the values they need.
- [ ] Nested classes that don't use the outer are `static`; when in doubt, look for `this$0` with `javap -p` or `getDeclaredFields()`.
- [ ] No double brace initialization; use `Map.of`, `List.of`.
- [ ] No dodging effectively final with `int[]` or `AtomicInteger` in streams; use `count()`, `sum()`, `reduce`.
- [ ] When an anonymous class becomes a lambda, every use of `this` (such as `bus.unsubscribe(this)`) still means the right thing.

**Sample prompt:**

```text
Review the code below for memory leaks.
For every lambda, inner class and anonymous class: what does it capture (this, fields, locals)?
Where is it stored (static field, executor, cache, event bus) and how long does that live?
Is there a way to unsubscribe it, and who calls it?
Suggest fixes: a static nested class or a lambda capturing only what it needs, plus an unsubscribe handle.
Don't change business behaviour.
```

## 6. Exercises for the AI era

**Key idea:** practise three things: spotting a "leak fix" that fixes nothing, choosing a design, and reading a growing heap.

### Exercise 1: Review an AI's "leak fix"

You ask an AI to fix a `ReportJob` whose listener is an inner class. It returns the version below, saying: "Leak fixed: a lambda doesn't create an inner class, so there's no more `this$0`". Is it right? Prove it and fix it.

```java
class ReportJob {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private int handled;

    void start() {
        EventBus.subscribe(event -> handled++);
    }
}
```

::::deep[Solution to Exercise 1]
The inner class `OnPriceChanged` uses the outer's `handled` field, so it has a `this$0` pointing at `ReportJob`. The static event bus keeps listeners forever, so no `ReportJob` (with its 50 MB buffer) is ever collected. Switching to the lambda `e -> handled++` doesn't help, since that lambda still captures `this`. Fix it at two levels: the listener must not hold the outer object, and it must always be unsubscribed.

```java
static final class EventBus {
    private static final List<Consumer<String>> LISTENERS = new CopyOnWriteArrayList<>();

    static Runnable subscribe(Consumer<String> listener) {
        LISTENERS.add(listener);
        return () -> LISTENERS.remove(listener);           // hand back a way to unsubscribe
    }
}

static class ReportJob implements AutoCloseable {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private final AtomicInteger handled = new AtomicInteger();
    private Runnable unsubscribe;

    static final class OnPriceChanged implements Consumer<String> {   // static: no this$0
        private final AtomicInteger counter;
        OnPriceChanged(AtomicInteger counter) { this.counter = counter; }
        @Override public void accept(String event) { counter.incrementAndGet(); }
    }

    void start() { unsubscribe = EventBus.subscribe(new OnPriceChanged(handled)); }

    @Override
    public void close() { if (unsubscribe != null) unsubscribe.run(); }
}

try (ReportJob job = new ReportJob()) {
    job.start();
    // ...
}
```

I ran the broken version with `-Xmx512m`: 100 jobs lead to `OutOfMemoryError`. The fixed version only retains the small listener and the `AtomicInteger`; the buffers get collected. In practice you find this kind of bug with a heap dump (`jcmd <pid> GC.heap_dump`) and by looking at the "path to GC roots" of the retained object in Eclipse MAT or IntelliJ.

In the AI's version, `handled++` means `this.handled++`, so the lambda captures `this`: the path `LISTENERS -> lambda -> ReportJob -> buffer` is still there. True, a lambda has no `this$0` field, but the lambda object holds `this` as a captured value. Proof: 100 jobs with `-Xmx512m` still end in `OutOfMemoryError`. A second bug: `subscribe` returns no way to unsubscribe, so even with a tiny listener the list grows with every job.
::::

### Exercise 2: Choose between two designs for an order

An `Order` class has an id and a status. An inner class `CustomerInfo` holds the customer's name and phone and prints them along with the order status. A static nested `DiscountHelper` computes a discount by status (10% when shipped, 0% when delivered or cancelled, 5% otherwise). There is also a local class for logging and an anonymous `Runnable`.

The AI suggests: (A) keep the structure, just turn the `Runnable` into a lambda; (B) make `CustomerInfo` a record and the discount rate a property of the status enum. Choose, explain, and say when the rate should **not** live in the enum.

::::deep[Solution to Exercise 2: the full code and a real-code review]
A single file you can run with `java Lab07.java`. The end of `main` adds two extra lines to show the `outer.new Inner()` syntax from outside and the discount for every status.

```java
import java.math.BigDecimal;

public class Lab07 {
    enum OrderStatus {
        PENDING("Chờ xác nhận"),
        SHIPPED("Đang giao hàng"),
        DELIVERED("Đã giao"),
        CANCELLED("Đã huỷ");

        private final String label;

        OrderStatus(String label) { this.label = label; }

        String label() { return label; }

        boolean isFinal() { return this == DELIVERED || this == CANCELLED; }
    }

    static class Order {
        private final String id;
        private OrderStatus status;
        private final CustomerInfo customer;

        Order(String id, OrderStatus status, String name, String phone) {
            this.id = id;
            this.status = status;
            this.customer = new CustomerInfo(name, phone);   // inside the outer, no this.new needed
        }

        class CustomerInfo {                                   // inner: reads the outer's status
            private final String name;
            private final String phone;
            CustomerInfo(String name, String phone) { this.name = name; this.phone = phone; }
            void printInfo() {
                System.out.println("Customer: " + name + " - " + phone + " | order status: " + status.label());
            }
        }

        static class DiscountHelper {                          // static nested: no outer needed
            private DiscountHelper() {}
            static BigDecimal discountRate(OrderStatus status) {
                return switch (status) {
                    case SHIPPED -> new BigDecimal("0.10");
                    case DELIVERED, CANCELLED -> BigDecimal.ZERO;
                    case PENDING -> new BigDecimal("0.05");
                };
            }
        }

        void process() {
            class Logger {                                     // local class: reads the outer's id
                void log(String message) { System.out.println("[LOG] order " + id + " - " + message); }
            }
            Logger logger = new Logger();
            logger.log("start processing, status: " + status.label());
            customer.printInfo();
            System.out.println("Discount: "
                + DiscountHelper.discountRate(status).movePointRight(2).stripTrailingZeros().toPlainString() + "%");
            System.out.println("Final status: " + status.isFinal());
        }

        String id() { return id; }
        OrderStatus status() { return status; }
    }

    public static void main(String[] args) {
        Order order = new Order("A001", OrderStatus.PENDING, "Lan", "0900000000");
        order.process();

        Runnable task = new Runnable() {                       // anonymous class
            @Override
            public void run() {
                System.out.println("Order " + order.id() + " is being processed in status: " + order.status().label());
            }
        };
        task.run();

        Order.CustomerInfo other = order.new CustomerInfo("Minh", "0911111111");   // creating an inner object from outside: outer.new
        other.printInfo();
        for (OrderStatus s : OrderStatus.values()) {
            System.out.println(s + " -> " + Order.DiscountHelper.discountRate(s));
        }
    }
}
```

```text
[LOG] order A001 - start processing, status: Chờ xác nhận
Customer: Lan - 0900000000 | order status: Chờ xác nhận
Discount: 5%
Final status: false
Order A001 is being processed in status: Chờ xác nhận
Customer: Minh - 0911111111 | order status: Chờ xác nhận
PENDING -> 0.05
SHIPPED -> 0.10
DELIVERED -> 0
CANCELLED -> 0
```

It works, but it's a syntax exercise. Reviewing it as real code, I'd change:

- **The discount rate** is a property of the status, so it belongs in the enum (`SHIPPED("Đang giao hàng", new BigDecimal("0.10"))`) rather than a helper class with a switch. The exhaustive switch at least catches a missing constant at build time; an `if` chain with an `else` returning 5% wouldn't. Use `BigDecimal`, not `double`, for money.
- **`CustomerInfo`** doesn't need the order status: a customer is immutable data, so it should be `record CustomerInfo(String name, String phone)`; printing it with the status is `Order`'s job. As an inner class, every `CustomerInfo` silently holds an `Order`.
- **The local `Logger` class** should be a real logger (SLF4J) in a `private static final` field.
- **The anonymous `Runnable`** becomes a lambda: `Runnable task = () -> System.out.println(...);`. `order` is effectively final, so it can be captured.

So choose (B). The rate should not live in the enum when it varies by tenant, by campaign or is tuned by operations. Then the enum keeps only the status, and the rate comes from configuration or a price table, so changing a number doesn't need a rebuild.
::::

### Exercise 3: Read a growing heap

A made-up scenario. Dashboard: old gen after each Full GC rises steadily by about 200 MB an hour, and the service hits OOM after 8 hours.

`jcmd <pid> GC.class_histogram`: `byte[]` takes 1.6 GB, with 31 `ReportJob` instances and 31 `ScheduledFutureTask`s, while only 2 jobs are running. Path to GC roots: `ScheduledThreadPoolExecutor$DelayedWorkQueue -> ScheduledFutureTask -> ReportJob$$Lambda -> ReportJob`. `start()` contains `scheduler.scheduleAtFixedRate(() -> flushProgress(), 0, 10, SECONDS)`. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
**Diagnosis:** each job schedules a periodic task and never cancels it. A periodic task stays in the executor's queue forever; the lambda `() -> flushProgress()` calls an instance method, so it captures `this` and keeps the `ReportJob` and its buffer alive. 31 tasks for 31 jobs, although 29 jobs have finished.

**First 15 minutes:** take a heap dump to keep the evidence (`jcmd <pid> GC.heap_dump`), then restart instances one at a time to buy time. If there is a flag to turn off progress reporting, turn it off.

**Root-cause fix:**

- Keep the `ScheduledFuture` returned by `scheduleAtFixedRate` and call `cancel(false)` in `close()`; run the job in try-with-resources.
- Let the task capture only what it needs (say, the job id and a counter), not the whole job.
- Alert on the trend of old-gen memory after GC, not only on OOM.
::::

::::deep[References]
Checked in November 2026:

- [JEP 395: Records](https://openjdk.org/jeps/395) (JDK 16): nested records and local records, enums and interfaces are implicitly static; inner classes may declare static members (before, only constant variables were allowed).
- [JEP 456: Unnamed Variables & Patterns](https://openjdk.org/jeps/456) (JDK 22).
- [JDK-8271623](https://bugs.openjdk.org/browse/JDK-8271623), release note [JDK-8277604](https://bugs.openjdk.org/browse/JDK-8277604): since JDK 18 javac omits an unused `this$0` field. The `Serializable` behaviour (it still keeps `this$0`) I checked directly on JDK 21: an anonymous `HashMap` has `this$0`, an empty anonymous `Runnable` doesn't.
::::

## Remember

- [ ] Default to static nested; a builder must be static.
- [ ] Draw the retention path `static field -> listener -> this$0 -> outer` and the two fixes.
- [ ] Locals in a lambda must be effectively final, fields needn't be; `this` in a lambda is the enclosing class.
- [ ] Anonymous classes still fit for extending a class, several methods, own state.
- [ ] Replace nested classes with records or sealed interface + records.
- [ ] Review AI-written callbacks: what they capture, how long they live, who unsubscribes them.

## Useful phrases for interviews

- "I **default to a static nested class**; an inner class keeps an **implicit reference to the enclosing instance**, which can leak memory."
- "The heap dump showed the **path to GC roots** going through `this$0`, so the listener was keeping the whole job alive."
- "Inside a lambda, **`this` refers to the enclosing instance**, whereas in an anonymous class it's the anonymous object itself."
- "Captured locals must be **effectively final** because the lambda gets a **copy of the value**, not the variable."
- "A **builder has to be a static nested class**, because no outer instance exists yet when you use it."
- "From outside, you create an inner object with **`outer.new Inner()`**, which shows it can't exist without the outer one."
- "I'd only reach for an **anonymous class** when I need state, several methods, or to extend an abstract class."
- "**Double brace initialization** creates an anonymous subclass, so I use `Map.of` instead."
