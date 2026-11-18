---
title: "Nested classes in Java: static nested, inner, local and anonymous classes, and lambdas"
description: "The four kinds of nested class and when to use each, the hidden outer reference that leaks memory, effectively final, how anonymous classes really differ from lambdas, records instead of nested classes, plus a complete Lab 07, a builder and a memory-leak hunt."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [nested-class, inner-class-memory-leak, anonymous-class, lambda, effectively-final]
---

> **Enums and nested classes** series: [1. Enums are classes](/en/posts/enum-va-nested-class) · [2. Enums in production](/en/posts/enum-trong-database-va-api) · **3. Nested classes and lambdas**

Nested classes are often seen as a way to keep code tidy, but picking the wrong kind has real consequences: an inner class registered as a listener can pin a 50 MB object in memory forever. This part covers the four kinds of nested class (static nested, inner, local, anonymous), the hidden reference to the outer object, the effectively final rule, the real differences between anonymous classes and lambdas, and when records or sealed interfaces replace them.

The exercises include Lab 07 from the Hỏi Dân IT material with a complete solution. You don't need [part 1](/en/posts/enum-va-nested-class) first: the `OrderStatus` enum used in the exercises is written out in full here. All code targets Java 21.

## 1. Nested classes: the four kinds

Java lets you declare classes inside other classes. There are four kinds, which differ in whether they're tied to an instance of the outer class and in where they can be used:

| Kind | Declared where | Tied to an outer instance | Can access | Typical use |
| --- | --- | --- | --- | --- |
| Static nested class | In the class body, with `static` | No | Outer's static members (including `private`) | Builders, data-structure nodes, helper DTOs |
| Inner class | In the class body, without `static` | Yes (`Outer.this`) | All members of the outer instance | Collection iterators, views over outer data |
| Local class | In a method/block, named | Yes, in a non-static context | Outer plus effectively final locals | A helper used several times in one method |
| Anonymous class | Inline in a `new` expression, unnamed | Yes, in a non-static context | Same as local classes | Implementing an interface/class once |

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

The default is **static nested**; drop `static` only when you truly need the outer instance.

### 1.1. Static nested classes

A static nested class is just a top-level class living in another class's namespace. It holds no reference to an outer instance, yet it can access the outer class's `private` members (and vice versa). The classic example is a Builder:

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

The builder must be static: while you're using it, no `HttpCall` exists yet to act as the outer instance. Other JDK examples: `HashMap.Node`, `Map.Entry`, `AbstractMap.SimpleEntry`.

### 1.2. Inner classes and the hidden outer reference

An inner (non-static) class is tied to an instance of the outer class. You need an outer object to create an inner object, and inside the inner class you can use the outer's fields as if they were your own:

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

To make that work, the compiler adds a hidden field to the inner class, `final Playlist this$0`, plus a hidden constructor parameter. Every `Cursor` holds a strong reference to the `Playlist` that created it. That's how `ArrayList.iterator()` works (`ArrayList.Itr` is an inner class), and it's the right use of an inner class: a helper object that only makes sense attached to its main object.

Since Java 16, inner classes may declare static members (previously a compile error).

:::pitfall[Inner classes and lambdas hold a hidden reference to the outer object and can leak memory]{level=senior}
Every inner class instance (and anonymous class, and any lambda that uses `this` or a field) holds a strong reference to the outer object. If that helper ends up somewhere long-lived, such as a listener on a static event bus, a task on a never-ending executor, or a cache entry, the outer object (and everything it holds) is never garbage-collected. Experiment: a `ReportJob` holding a 50 MB buffer registers an inner-class listener that does `handled++`; creating 100 jobs with `-Xmx512m` ends in `OutOfMemoryError`. Fix it by turning the listener into a static nested class that receives only what it needs (an `AtomicInteger`), and always unsubscribe when the job ends. A heap dump shows the retention path as `EventBus.LISTENERS -> OnPriceChanged.this$0 -> ReportJob`.
:::

:::til[Since JDK 18, javac drops `this$0` when the inner class doesn't use the outer]{level=senior}
Before JDK 18, every inner class and anonymous class in a non-static context had a `this$0` field, used or not. Since JDK 18 (JDK-8271623), javac keeps it only when the class body actually uses the outer instance; the exception is `Serializable` classes, which always keep it. Check with `Inner.class.getDeclaredFields()`: an empty inner class has no `this$0`, but as soon as the body reads one outer field, it appears. So an anonymous `HashMap` (which is Serializable) in a non-static method always holds the outer object. Don't rely on this optimization to avoid leaks; static nested is still the default.
:::

### 1.3. Local classes

A local class is declared inside a method or block, has a name, and is only usable within that scope. It can read the outer's fields and **effectively final** local variables:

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

Local classes are rare in modern code because lambdas or **local records** cover most cases. Note: local records, local enums and local interfaces (Java 16+) are implicitly static, so they **cannot** read local variables or `this` of the enclosing method; `record R(int v) { String show() { return prefix + v; } }` with `prefix` being a local variable is a compile error. Pass the value in as a record component instead.

### 1.4. Anonymous classes

An anonymous class is declared and instantiated in the same expression, with no name. It can implement an interface or extend a class (including an abstract one), and can have fields and several methods:

```java
Comparator<Order> byTotalDesc = new Comparator<>() {
    @Override
    public int compare(Order a, Order b) {
        return b.total().compareTo(a.total());
    }
};
```

Before Java 8, this was the only way to pass "a function" around. Today, for interfaces with a single abstract method, lambdas replace them almost entirely. Anonymous classes still earn their place when you need to extend an abstract class, implement an interface with several methods, or keep state.

:::pitfall[Double brace initialization creates an anonymous subclass that holds the outer object]{level=mid}
`new HashMap<>() {{ put("a", 1); }}` looks like special initialization syntax, but it's actually an **anonymous subclass** of `HashMap` with an instance initializer. Consequences: every use site produces a new class (`Outer$1`, `Outer$2`...), `getClass()` is no longer `HashMap`, and because `HashMap` is `Serializable`, in a non-static method the object always carries a `this$0` field pointing at the outer object, even on JDK 18+. Return that map or put it in a cache and you keep the outer object alive. Use `Map.of(...)`, `List.of(...)` (immutable), or create the map and `put` normally.
:::

## 2. Effectively final: why lambdas and anonymous classes only see "assigned once" locals

Lambdas, anonymous classes and local classes may only use local variables that are `final` or **effectively final** (never reassigned after initialization). The reason is how they're implemented: local variables live on the method's stack, while a lambda may run after the method has returned, even on another thread. So the compiler **copies the variable's value** into the lambda object (as a field or hidden parameter). If you could reassign the variable afterwards, the copy and the original would diverge; Java simply forbids it so nobody has to guess.

```java
int count = 0;
Runnable r = () -> count++;   // error: local variables referenced from a lambda expression
                              //        must be final or effectively final
```

The rule only applies to **local variables**. Object fields can be read and written freely, because the lambda captures `this`, not a copy of the field. For more basic examples, see [Java basics part 2](/en/posts/java-co-ban-phan-2).

:::pitfall[Working around effectively final with a one-element array or `AtomicInteger` is usually a design smell]{level=mid}
The trick `int[] counter = {0}; list.forEach(x -> counter[0]++);` compiles because `counter` itself is never reassigned, only the array contents change. But it smuggles shared mutable state into the lambda: with `parallelStream()` or when the lambda runs on an executor, `counter[0]++` is a race condition that produces wrong results with no error. With streams, use the built-in reductions (`count()`, `sum()`, `reduce`, `Collectors.groupingBy(..., counting())`). If you really need a counter shared across threads, use `AtomicInteger`/`LongAdder` deliberately, not as a trick to satisfy the compiler. See the [threads and concurrency post](/en/posts/race-condition-volatile-deadlock) for more on race conditions.
:::

## 3. How anonymous classes and lambdas really differ

A lambda isn't "short syntax for an anonymous class". They differ in semantics and in how the JVM runs them:

| Aspect | Anonymous class | Lambda |
| --- | --- | --- |
| `this` | The anonymous class instance itself | The enclosing class instance (lexical scope) |
| Target | Any interface or class (including abstract) | Functional interfaces only (one abstract method) |
| State, multiple methods | Fields, several methods, initializers | No fields of its own |
| Variable scope | New scope, may redeclare (shadow) outer names | Same scope as the enclosing method; redeclaring a name is an error |
| Compilation | A separate `.class` file (`Outer$1.class`) per declaration site | The body becomes a private method of the enclosing class; the actual class is spun at runtime via `invokedynamic` + `LambdaMetafactory` |
| Instances | A new object every time the expression runs | A non-capturing lambda is typically reused as one instance (a HotSpot implementation detail, not specified); a capturing lambda creates a new object |
| Holds the outer | Whenever it uses the outer (and always if Serializable) | Only if the body uses `this`, a field or an instance method |
| Serialization | Serializable if the supertype is, dragging the outer object along | Only if the target type is Serializable (`(Runnable & Serializable) () -> ...`); the serialized form depends on compiler-generated method names, very brittle, avoid it |

The `this` difference is easiest to see by running it:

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

On performance: an anonymous class costs loading a separate class per declaration site (an application with thousands of them shows it in startup time and metaspace). A lambda costs one `invokedynamic` bootstrap the first time it runs, and is cheap afterwards. In normal business code the difference isn't a reason to choose one over the other; choose by semantics.

:::tradeoff[Anonymous class or lambda]{level=mid}
- **Lambda**: the default for any functional interface. Short, `this` refers to the enclosing class as readers expect, no extra class file, and it doesn't capture the outer object unless it uses it.
- **Anonymous class**: when you need to extend an (abstract) class, implement an interface with several abstract methods, keep your own fields (e.g. a counter belonging to the handler), or need `this` to be the handler itself (self-unsubscribing with `bus.unsubscribe(this)`).
- **Method reference** (`Order::total`, `this::handle`): when the lambda just calls one existing method; even easier to read than a lambda.
- When the logic grows beyond a few lines, don't cram it into a lambda or anonymous class: extract a named method, or a separate class you can test on its own.
:::

## 4. When to use records and sealed interfaces instead of nested classes or enums

Many nested classes in older Java code are just "bags of data": a few `private final` fields, a constructor, getters, `equals`/`hashCode`. Since Java 16, that's the job of a **record**:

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

A quick guide:

- Immutable data compared by value: a **record** (nested if only this class uses it, or a local record inside a method).
- A fixed set of values with the same shape: an **enum**.
- A fixed set of cases, each carrying its own data: a **sealed interface + records**.
- A stateful object with behavior that doesn't depend on an outer instance: a **static nested class** (or a top-level class if it's widely used).
- A helper tightly bound to one outer instance, like an iterator or a view: an **inner class**.
- A function passed once: a **lambda** or method reference.

## Exercises

### 1. Lab 07: all four nested classes in one order (and what to fix)

**Task (paraphrased):** an `Order` class has an id and a status. In its processing method, use a local class to log; an inner class holds the customer's name and phone and prints them along with the order status; a static nested class computes a discount by status (10% when shipped, 0% when delivered/cancelled, 5% otherwise); and in `main`, an anonymous `Runnable` prints which status the order is being processed in. The status enum has a Vietnamese description and a method telling whether the status is final (delivered or cancelled).

**Solution:** a single file you can run with `java Lab07.java`. The end of `main` adds two extra lines to show the `outer.new Inner()` syntax from outside and the discount for every status.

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

- **The discount rate** is a property of the status, so it belongs in the enum (`SHIPPED("Đang giao hàng", new BigDecimal("0.10"))`) rather than a helper class with a switch. The exhaustive switch above at least catches a missing constant at build time; an `if` chain with an `else` returning 5% wouldn't. Use `BigDecimal`, not `double`, for money.
- **`CustomerInfo`** doesn't need the order status to exist: a customer is immutable data, so it should be `record CustomerInfo(String name, String phone)`; printing it with the status is `Order`'s job. As an inner class, every `CustomerInfo` silently holds an `Order`.
- **The local `Logger` class** should be a real logger (SLF4J) in a `private static final` field.
- **The anonymous `Runnable`** becomes a lambda: `Runnable task = () -> System.out.println(...);`. `order` is effectively final, so it can be captured.

### 2. A builder as a static nested class, with validation

**Task:** write an immutable class describing an HTTP call (url required, method defaulting to GET, headers, timeout defaulting to 5 seconds) with a builder; the builder must reject non-positive timeouts and GET requests that declare a `Content-Type`.

**Solution:** take `HttpCall` from section 1.1 and add validation to the builder. Check individual parameters in the setters (fail early and clearly), and cross-field constraints in `build()`.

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

### 3. Find and fix the memory leak

**Task:** a report job holds a large buffer and registers an inner-class listener on a static event bus to count events. After a few hours, the service dies with `OutOfMemoryError`. Explain and fix it.

**Solution:** the inner class `OnPriceChanged` uses the outer's `handled` field, so it has a `this$0` pointing at `ReportJob`. The static event bus keeps listeners forever, so no `ReportJob` (with its 50 MB buffer) is ever collected. Switching to the lambda `e -> handled++` doesn't help either, since that lambda still captures `this`. Fix it at two levels: the listener must not hold the outer object, and it must always be unsubscribed.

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

## Interview questions

### Junior

:::interview[What's the difference between a static nested class and an inner class?]{level=junior}
A static nested class isn't tied to any outer instance: you create it with `new Outer.Nested()` and it can only use the outer's static members. An inner class is tied to an outer instance: you create it with `outer.new Inner()`, it can use all of the outer's fields, and it keeps a hidden reference to the outer object. Default to static nested and only use inner when you really need the outer's state.
:::

:::interview[How do you create an inner-class object from outside the outer class? How does a local class differ from an anonymous class?]{level=junior}
From outside you need an outer object: `Order.CustomerInfo c = order.new CustomerInfo(...)`; inside an instance method of the outer class, plain `new CustomerInfo(...)` works (it's an implicit `this.new`). A local class has a name, is declared inside a method, has constructors and can be reused several times in that method. An anonymous class has no name, is declared and instantiated in one expression, is used once, has no constructor of its own (it uses an instance initializer), and either extends one class or implements one interface.
:::

### Mid

:::interview[What does `this` refer to inside a lambda versus inside an anonymous class?]{level=mid}
In an anonymous class, `this` is the anonymous class instance itself. In a lambda, `this` is the enclosing class instance, because a lambda doesn't introduce a new scope (which is also why a lambda can't redeclare an outer local variable's name). In practice: if a handler needs to unsubscribe itself with `unsubscribe(this)`, you need an anonymous class; and `toString()` called inside a lambda belongs to the enclosing class.
:::

:::interview[Why must local variables used in a lambda be effectively final?]{level=mid}
A lambda may run after the method has returned, or on another thread, while local variables live on the method's stack. So the compiler copies the variable's value into the lambda. If reassignment were allowed, the copy and the original would diverge and invite race conditions; Java forbids it to avoid that. Fields aren't restricted because the lambda captures `this`. The one-element-array workaround compiles but is usually bad design; with streams, use `reduce` or collectors.
:::

:::interview[Why is a builder usually a static nested class?]{level=mid}
A builder exists **before** the object it builds, so there's no outer instance to attach it to; as an inner class you'd need an existing object just to create the builder, which makes no sense. As a nested class it can call the outer class's `private` constructor, so only the builder can create objects and every validation step goes through it. It lives in the outer class's namespace (`HttpCall.Builder`), and being static it holds no hidden reference to any object.
:::

### Senior

:::interview[Describe a backend scenario where an inner class or lambda leaks memory, and how you'd find it.]{level=senior}
Example: a service creates a report-processing object holding a lot of data, then registers an inner class or lambda (which uses that object's fields) as a listener on a static event bus, or schedules it on a periodic executor without cancelling it. The listener holds `this$0` or `this`, so the large object is never collected. The symptom is heap usage after each full GC creeping up until an OOM. Find it with a heap dump: look at the dominator tree and the path to GC roots, and you'll see `static field -> listener -> this$0 -> large object`. Fix: make the listener a static nested class that holds only what it needs, always unsubscribe (return an `AutoCloseable` handle), or use weak references where appropriate.
:::

## Useful phrases for interviews

- "I **default to a static nested class**; an inner class keeps an **implicit reference to the enclosing instance**, which can leak memory."
- "The heap dump showed the **path to GC roots** going through `this$0`, so the listener was keeping the whole job alive."
- "Inside a lambda, **`this` refers to the enclosing instance**, whereas in an anonymous class it's the anonymous object itself."
- "Captured locals must be **effectively final** because the lambda gets a **copy of the value**, not the variable."
- "A **builder has to be a static nested class**, because no outer instance exists yet when you use it."
- "From outside, you create an inner object with **`outer.new Inner()`**, which shows it can't exist without the outer one."
- "I'd only reach for an **anonymous class** when I need state, several methods, or to extend an abstract class."
- "**Double brace initialization** creates an anonymous subclass, so I use `Map.of` instead."

---

Notes based on the Hỏi Dân IT Java Core material plus my own research, rewritten in my own words.
