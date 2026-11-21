---
title: "Lambdas and the Stream API: functional interfaces, lazy pipelines, Collectors and the traps"
description: "Functional interfaces, method references, lazy pipelines and short-circuiting, Collectors (groupingBy, partitioningBy, toMap with a merge function), Optional done right, the cost of boxing measured with a benchmark, parallel streams and the traps that show up in production. Code runs on JDK 21."
date: 2026-11-18
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [stream-api, lambda, functional-interface, collectors, optional, parallel-stream]
---

The Stream API is in almost every Java service, and it is also where many hard-to-see bugs come from: `toMap` blowing up on a duplicate key, `parallelStream` corrupting a list, `peek` never running. After this post you can read a pipeline the way the JVM runs it, pick the right collector, and know when a plain `for` loop is better. Lambda basics (`this`, effectively final, lambdas versus anonymous classes) are covered in [Nested classes and lambdas](/en/posts/nested-class-va-lambda) and are not repeated here.

:::summary
- A functional interface has exactly **one** abstract method; lambdas and method references are just short ways to create an instance of it.
- Pipeline = source → intermediate operations (lazy, return a stream) → **one** terminal operation (runs the whole thing). No terminal operation, nothing runs.
- Elements travel **one at a time** through the whole chain, so `findFirst`, `anyMatch` and `limit` can stop early (short-circuit).
- `Stream.toList()` returns an **unmodifiable** list; `Collectors.toList()` currently returns an `ArrayList`, but that is not specified.
- `toMap` throws `IllegalStateException` on a duplicate key; always consider the third argument, the merge function.
- Trap #1: side effects in lambdas (adding to an outside list, counting in an outside variable), especially with `parallel()`: in my run, 100,000 elements became 21,630.
- Boxing is a real cost: `Stream<Long>` + `reduce` was about 2.4 times slower than `IntStream` in my rough benchmark.

**Picture it:** a stream is a factory line: installing the conveyor belts (intermediate operations) runs nothing; pressing the button at the end (the terminal operation) sends each item through the stations one by one.
:::

**At a glance:**

```mermaid
flowchart LR
  SRC["Source: list, array, Stream.of"] --> MID["Intermediate (lazy): filter, map, flatMap, sorted"]
  MID --> TERM["Terminal: collect, reduce, findFirst"]
  TERM --> RES["Result"]
  MID -.->|"no terminal"| NONE["Nothing runs"]
  TERM -.->|"stop early"| SC["findFirst, anyMatch, limit"]
  TERM --> COL["Collectors: groupingBy, toMap + merge"]
  MID -.->|"traps"| SE["Side effects, peek, reusing a stream"]
```

::::sheet
### Functional interfaces
An interface with exactly **one** abstract method. Lambdas and method references (`String::length`) are just short ways to write an instance of it.

| Interface | Signature | Used for |
| --- | --- | --- |
| `Function<T, R>` | `R apply(T)` | `map` |
| `Predicate<T>` | `boolean test(T)` | `filter` |
| `Consumer<T>` | `void accept(T)` | `forEach` |
| `Supplier<T>` | `T get()` | `orElseGet`, factories |

### The lazy pipeline
Intermediate operations only **describe** work; the terminal operation pulls data through. Elements travel **one at a time** through the whole chain, so `findFirst` can stop early.

```mermaid
flowchart TD
  S["Source: a, bb, ccc, dddd"] --> F["filter: a dropped, bb passes"]
  F --> M["map: BB"]
  M --> T["findFirst: stops at once"]
  T -.-> X["ccc, dddd are never read"]
```

### Collectors you'll use
`groupingBy` splits by key and takes a downstream collector per group. `toMap` throws `IllegalStateException` on a **duplicate key**, so pass a merge function.

```java
// revenue per customer, sorted map
orders.stream().collect(groupingBy(
    Order::customer, TreeMap::new,
    summingLong(Order::amount)));
// duplicate key: keep the largest order
orders.stream().collect(toMap(
    Order::customer, Order::amount, Math::max));
```

### Using Optional properly
`Optional` is a **return type** for "there may be no result". Don't use it for fields, parameters or collection elements.

- `orElse(x)` always evaluates `x`; `orElseGet` only when empty
- Missing is a business error: `orElseThrow(...)`
- `isPresent()` + `get()` is just a longer null check
- An empty collection beats `Optional<List<T>>`

### The cost of boxing
A `Stream<Integer>` holds objects, and each step may allocate new ones. `IntStream` and `LongStream` work on primitives directly. Rough run over 10 million numbers, JDK 21:

| Style | Median |
| --- | --- |
| `for` loop over `int[]` | ~21 ms |
| `IntStream` | ~30 ms |
| `Stream<Long>` + `reduce` | ~73 ms |
| Parallel `IntStream`, 10 cores | ~6 ms |

### Parallel streams
`parallel()` runs on `ForkJoinPool.commonPool()`, shared by the whole JVM. It pays off only with big data, CPU-heavy work, **no side effects** and no I/O.

```java
List<Integer> unsafe = new ArrayList<>();
IntStream.range(0, 100_000).parallel()
    .forEach(unsafe::add); // size = 21630
List<Integer> safe = IntStream.range(0, 100_000)
    .parallel().boxed().toList(); // 100000
```

### Remember
- No terminal operation, nothing runs.
- `Stream.toList()` returns an unmodifiable list.
- `sorted` on an infinite stream hangs; put `limit` first.
- A stream can be consumed only once.
### Interview points
- `map` vs `flatMap`? → `flatMap` turns each element into a stream, then flattens.
- Are streams slower than `for`? → Slightly in hot loops; boxing is the big gap.
- When not to go parallel? → In request handlers, with I/O, with poorly splitting sources.
### Common mistakes
- Business logic in `peek`: `count()` may skip the whole pipeline.
- Catching checked exceptions in a lambda and returning `null`, hiding the error.
- `toMap` without a merge function: tests pass, production fails on duplicates.
::::

## 1. Functional interfaces: a one-method contract

**Key idea:** a functional interface is an interface with exactly one abstract method (it may add any number of `default` and `static` methods). Any lambda that matches that method's signature is a valid instance.

`@FunctionalInterface` is optional but worth writing: the compiler stops anyone from adding a second abstract method. `java.util.function` covers most cases:

| Interface | Signature | Use it for |
| --- | --- | --- |
| `Function<T, R>` | `R apply(T)` | Transforming (`map`) |
| `Predicate<T>` | `boolean test(T)` | Filtering (`filter`), with `and`, `or`, `negate`, `Predicate.not` |
| `Consumer<T>` | `void accept(T)` | Doing something with a value (`forEach`) |
| `Supplier<T>` | `T get()` | Producing a value lazily (`orElseGet`, factories) |
| `UnaryOperator<T>` / `BinaryOperator<T>` | `T apply(T)` / `T apply(T, T)` | Same type in and out; `reduce` takes a `BinaryOperator` |
| `BiFunction<T, U, R>` | `R apply(T, U)` | Two arguments, like the remapping function of `Map.merge` |
| `IntFunction`, `ToLongFunction`, `IntPredicate`… | primitive variants | Avoiding boxing (see section 6) |

Define your own when a business name reads better, or when you need to throw a checked exception:

```java
@FunctionalInterface
interface PriceRule {
    long apply(long price);                                   // the single abstract method
    default PriceRule then(PriceRule next) { return p -> next.apply(apply(p)); }
    static PriceRule percentOff(int pct) { return p -> p * (100 - pct) / 100; }
}

PriceRule rule = PriceRule.percentOff(10).then(p -> p - 5);
rule.apply(100);                                              // 85
```

## 2. Lambdas and method references

**Key idea:** a lambda is not a short anonymous class: `this` refers to the enclosing class, and it can only capture effectively final local variables (it gets a copy of the value). When a lambda only calls an existing method, a method reference reads better.

Details on `this` and capture are in [the nested classes and lambdas post](/en/posts/nested-class-va-lambda). What matters for streams: lambdas should be **pure functions** (the result depends only on the input, no outside state is changed).

The four kinds of method reference:

| Kind | Example | Equivalent lambda |
| --- | --- | --- |
| Static method | `Integer::parseInt` | `s -> Integer.parseInt(s)` |
| Instance method of a particular object (bound) | `prefix::concat` | `s -> prefix.concat(s)` |
| Instance method of the first argument (unbound) | `String::length` | `s -> s.length()` |
| Constructor | `ArrayList::new` | `() -> new ArrayList<>()` |

:::pitfall[A bound method reference evaluates its object at creation, a lambda at each call]{level=mid}
`config.prefix()::concat` calls `config.prefix()` **once**, when the reference is created; if it returns `null`, you get a `NullPointerException` on that very line (I ran it). The lambda `s -> config.prefix().concat(s)` calls it again on every invocation. The two are not equivalent when the source object can change or be `null`.
:::

## 3. The stream pipeline: source, intermediate, terminal

**Key idea:** intermediate operations only **describe** the work and return a new stream; the terminal operation pulls the data through. Each element goes down the whole chain before the next one starts, so short-circuiting operations can stop early.

Run it with a log line in each step:

```java
Stream<String> s = Stream.of("a", "bb", "ccc", "dddd")
    .filter(x -> { System.out.println("filter " + x); return x.length() > 1; })
    .map(x -> { System.out.println("map " + x); return x.toUpperCase(); });
System.out.println("pipeline built, nothing ran yet");
System.out.println("first = " + s.findFirst().orElseThrow());
```

```text
pipeline built, nothing ran yet
filter a
filter bb
map bb
first = BB
```

`"ccc"` and `"dddd"` are never read. Laziness lets the stream fuse all steps into one pass, stop early, and work on infinite sources (`Stream.iterate`) as long as there is a `limit` or `takeWhile`.

| Group | Examples | Notes |
| --- | --- | --- |
| Stateless intermediate | `filter`, `map`, `flatMap`, `peek` | Each element handled independently |
| Stateful intermediate | `sorted`, `distinct`, `limit`, `skip` | Must remember elements seen; `sorted` reads the **whole** source before emitting the first element |
| Short-circuiting terminal | `findFirst`, `findAny`, `anyMatch`, `allMatch`, `noneMatch` | Stops as soon as the answer is known |
| Ordinary terminal | `collect`, `reduce`, `count`, `forEach`, `toList` | Reads everything |

:::pitfall[`sorted` or `distinct` on an infinite stream hangs the program]{level=mid}
`Stream.iterate(1, x -> x + 1).sorted().limit(5)` never finishes: `sorted` has to read an infinite source. Put `limit` **before** it, or use `Stream.iterate(seed, hasNext, next)`, which has a stop condition.
:::

## 4. Common operations

**Key idea:** `map` turns one element into one element; `flatMap` turns one element into **a stream** and flattens it. `reduce` folds into a single immutable value; `collect` accumulates into a container (list, map, string).

```java
record Order(String id, String customer, String status, long amount, List<String> skus) {}

orders.stream().map(Order::skus).toList();                        // [[A, B], [B], [C, A], [D], [A]]
orders.stream().flatMap(o -> o.skus().stream()).distinct().sorted().toList();   // [A, B, C, D]

orders.stream()
    .sorted(Comparator.comparing(Order::customer)
        .thenComparing(Order::amount, Comparator.reverseOrder()))
    .map(Order::id).toList();                                     // [o3, o1, o5, o2, o4]

long total = orders.stream().mapToLong(Order::amount).sum();      // 750, no boxing
```

`reduce(identity, op)` needs an **associative** `op` (`(a op b) op c == a op (b op c)`) and a truly neutral `identity`, or the parallel version gives wrong results. Addition, multiplication and `max` are associative; subtraction is not.

### 4.1. Collectors: groupingBy, partitioningBy, toMap, joining

**Key idea:** `groupingBy` splits by a key into `Map<K, List<V>>` and takes an optional "downstream collector" to fold each group. `toMap` keeps exactly one value per key, so you must say what happens when keys collide.

```java
// PAID revenue per customer, sorted map
Map<String, Long> revenue = orders.stream()
    .filter(o -> o.status().equals("PAID"))
    .collect(groupingBy(Order::customer, TreeMap::new, summingLong(Order::amount)));
// {an=320, binh=300}

// Always has both keys, true and false
Map<Boolean, List<String>> bigSmall = orders.stream()
    .collect(partitioningBy(o -> o.amount() >= 100, mapping(Order::id, toList())));
// {false=[o2, o4], true=[o1, o3, o5]}

orders.stream().collect(toMap(Order::customer, Order::amount));
// IllegalStateException: Duplicate key an (attempted merging values 120 and 200)

Map<String, Long> maxByCustomer = orders.stream()
    .collect(toMap(Order::customer, Order::amount, Math::max, LinkedHashMap::new));
// {an=200, binh=300, chi=50}

orders.stream().map(Order::id).collect(joining(", ", "[", "]"));   // [o1, o2, o3, o4, o5]
```

Common downstream collectors: `counting()`, `summingLong`, `mapping`, `filtering`, `maxBy`, `toSet()`, `collectingAndThen`.

:::pitfall[`toMap` duplicate keys only blow up when real data has duplicates]{level=mid}
Tests with one order per customer pass; production meets a customer with two orders and throws `IllegalStateException`. Every time you write `toMap`, ask: is the key really unique? If not, pass a merge function (`Math::max`, `Long::sum`) or use `groupingBy`. `toMap` also throws `NullPointerException` if a **value** is `null` (it uses `Map.merge`).
:::

:::tradeoff[`Stream.toList()` or `Collectors.toList()`]{level=mid}
- **`Stream.toList()`** (Java 16): short, returns an unmodifiable list (`add` throws `UnsupportedOperationException`), and **allows** `null` elements. The default for read-only results.
- **`Collectors.toList()`**: currently returns a mutable `ArrayList`, but the Javadoc promises nothing about type, mutability or thread safety. If you need to modify it, say so with `toCollection(ArrayList::new)`.
- **`Collectors.toUnmodifiableList()`** (Java 10): unmodifiable and **rejects** `null` (throws `NullPointerException`).
:::

## 5. Optional done right

**Key idea:** `Optional` is a **return type** that says "there may be no result". Don't use it for fields, method parameters or collection elements, and never call `get()` unless you know a value is there.

```java
String customer = orders.stream()
    .filter(o -> o.amount() > 250).findFirst()
    .map(Order::customer)
    .orElse("none");                                    // binh
```

- `orElse(x)` **always** evaluates `x`, even when a value is present; `orElseGet(() -> x)` only evaluates it when empty. I ran `Optional.of("cached").orElse(expensive())` and `expensive()` was still called. For costly defaults (a DB query, a big object) use `orElseGet`.
- If a missing value is a business error, use `orElseThrow(() -> new OrderNotFoundException(id))`.
- `isPresent()` + `get()` is just a longer `if (x != null)`; use `map`, `filter`, `ifPresentOrElse`. An empty collection beats `Optional<List<T>>`.

:::til[Spring Data returns `Optional` from `findById`, but `Optional` doesn't belong in JPA entities or DTOs]{level=junior}
`Optional` is not `Serializable` and was designed as a return type (per Brian Goetz, the API's architect). `Optional` fields in an entity or DTO make JPA and Jackson awkward; keep the field nullable and return `Optional` from a getter if needed.
:::

## 6. Primitive streams and the cost of boxing

**Key idea:** a `Stream<Integer>` holds `Integer` objects; each step may allocate new objects (boxing) and read through pointers. `IntStream`, `LongStream` and `DoubleStream` work directly on primitives and come with `sum`, `average` and `summaryStatistics`.

I measured the sum of squares of the even numbers in 10 million ints on JDK 21, an Apple M4 with 10 cores, median of 15 runs after 15 warm-up runs. **This is a rough `System.nanoTime` measurement, not JMH**, only good for orders of magnitude:

| Version | Median (ms) |
| --- | --- |
| `for` loop over `int[]` | ~21 |
| `IntStream` over `int[]` | ~30 |
| `for` loop over `List<Integer>` | ~28–34 |
| `Stream<Integer>` + `mapToLong` + `sum` | ~28–32 |
| `Stream<Integer>` → `map` to `Long` + `reduce(0L, Long::sum)` | ~73 |
| Parallel `IntStream` (10 cores) | ~6 |

The `for` loop is about 1.5 times faster than the stream in a very hot loop; the biggest gap comes from **boxing** (73 versus 30). With a few hundred elements and some I/O per element, this difference is noise next to one DB query. Choose for readability; reach for `mapToLong`/`IntStream` when the data is large.

::::deep[The benchmark code and how to read it]
```java
cases.put("IntStream over int[]",
    () -> Arrays.stream(arr).filter(x -> x % 2 == 0).asLongStream().map(x -> x * x).sum());
cases.put("Stream<Long> boxed + reduce",
    () -> list.stream().filter(x -> x % 2 == 0).map(x -> (long) x * x).reduce(0L, Long::sum));

for (var e : cases.entrySet()) {
    for (int i = 0; i < 15; i++) check += e.getValue().getAsLong();   // JIT warm-up
    long[] t = new long[15];
    for (int i = 0; i < t.length; i++) {
        long s = System.nanoTime();
        check += e.getValue().getAsLong();                             // use the result, avoid dead-code elimination
        t[i] = System.nanoTime() - s;
    }
    Arrays.sort(t);
    System.out.printf("%-30s median %6.1f ms%n", e.getKey(), t[t.length / 2] / 1e6);
}
```

Why "rough": all cases share one JVM so their JIT profiles affect each other, GC is not controlled, and three runs varied by 10–20%. For numbers that go into a design document, use JMH (separate forks, `Blackhole`). The qualitative conclusions (boxing costs, parallel only pays off on large data) were stable across runs.
::::

## 7. Parallel streams: when not to

**Key idea:** `parallel()` splits the source, runs the parts on `ForkJoinPool.commonPool()` (by default cores - 1 threads) and combines the results. It only pays off with large data, CPU-heavy work per element, a source that splits well, and no side effects.

With the same computation on **1,000** elements I measured ~0.4 µs per call sequential and ~16 µs parallel: the cost of splitting is larger than the work itself. With 10 million elements it flips (~6 ms versus ~30 ms).

Don't use parallel streams:

- **Inside a web request handler.** Every parallel stream in the JVM shares the `commonPool`; one heavy request takes it over and slows the others down.
- **With I/O or blocking calls** (HTTP, DB queries) in the lambda: the few `commonPool` threads get blocked. Parallel I/O belongs on a dedicated executor or virtual threads ([ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread)).
- **When the source splits badly** (`LinkedList`, `Stream.iterate`) or **you need order** (`forEachOrdered` and `limit` keep order but lose most of the gain).

:::pitfall[Writing to an outside collection from a parallel stream lambda loses data]{level=senior}
```java
List<Integer> unsafe = new ArrayList<>();
IntStream.range(0, 100_000).parallel().forEach(unsafe::add);
// my run: size = 21630; other runs throw ArrayIndexOutOfBoundsException
List<Integer> safe = IntStream.range(0, 100_000).parallel().boxed().toList();   // 100000
```
`ArrayList` is not thread-safe, and nothing warns you. The fix is to let the stream combine the results (`toList`, `collect`), not `Collections.synchronizedList` (correct, but the parallelism is gone). Side effects in a sequential stream also break the day someone adds `.parallel()`. Related: [race conditions](/en/posts/race-condition-volatile-deadlock).
:::

## 8. Other common traps

**Key idea:** a stream can be used only once, `peek` is not guaranteed to run, and lambdas cannot throw checked exceptions. All three compile fine and only show up at runtime or as ugly code.

- **Reusing a stream**: a second terminal operation throws `IllegalStateException: stream has already been operated upon or closed`. Don't store a `Stream` in a field or return one to be consumed several times; return a collection, or a `Supplier<Stream<T>>` if you really must.
- **Ordering**: `groupingBy` returns a `HashMap` by default, with no defined order; pass `TreeMap::new` when order matters.

:::pitfall[`peek` is not a place for logic: it may not run]{level=mid}
`List.of(1, 2, 3).stream().peek(System.out::println).count()` prints **nothing** on JDK 21 and returns 3: since Java 9, `count()` knows the source size and skips the pipeline. Add a `filter` and `peek` runs again. The Javadoc says `peek` exists "mainly to support debugging". Don't use it for business logging, sending events or mutating objects.
:::

:::pitfall[Checked exceptions in lambdas: don't swallow them]{level=mid}
`Function.apply` declares no `throws`, so `map(Files::readString)` doesn't compile. The common workaround is `catch` and `return null`, which makes the error vanish. Better: wrap it in an `UncheckedIOException` that keeps the cause, or return `Stream.empty()` via `flatMap` if the business allows dropping bad elements. Checked versus unchecked is covered in [the exceptions post](/en/posts/exception-trong-java).
:::

::::deep[A helper to wrap checked exceptions and drop bad elements with flatMap]
```java
@FunctionalInterface
interface ThrowingFunction<T, R> {
    R apply(T t) throws Exception;

    static <T, R> Function<T, R> unchecked(ThrowingFunction<T, R> f) {
        return t -> {
            try { return f.apply(t); }
            catch (IOException e) { throw new UncheckedIOException(e); }
            catch (Exception e) { throw new RuntimeException(e); }
        };
    }
}

paths.stream().map(ThrowingFunction.unchecked(Files::readString)).toList();
// missing file -> UncheckedIOException, cause = NoSuchFileException

static Stream<Integer> tryParse(String s) {
    try { return Stream.of(Integer.parseInt(s)); }
    catch (NumberFormatException e) { return Stream.empty(); }       // drop the bad element, on purpose
}
List.of("1", "x", "3").stream().flatMap(Main::tryParse).toList();   // [1, 3]
```
Dropping bad elements only makes sense when the business allows it (an import file with junk lines). In practice, count or log the dropped lines so data doesn't disappear silently.
::::

:::tradeoff[Stream or `for` loop]{level=mid}
- **Stream**: transforming and aggregating data (filter, group, count, join) reads like a description of the result; fewer temporary variables; easy to parallelise.
- **`for` loop**: complex `break`/`continue`, early exit on several conditions, checked exceptions, updating several variables at once, or a very hot loop over a primitive array.
- The criterion is whether a reviewer understands it in a few seconds, not the line count.
:::

## Exercises

### 1. Order report

**Task:** from the `Order` list (add customer `dung` with a `PAID` order of 90 and SKUs `[B, B]`), (a) get the top 2 customers by `PAID` revenue, ties broken by name; (b) count in how many orders each SKU appears (an order with two `B`s counts once), sorted by SKU.

::::deep[Solution 1: groupingBy, sorting entries and distinct inside flatMap]
```java
List<Map.Entry<String, Long>> top = orders.stream()
    .filter(o -> o.status().equals("PAID"))
    .collect(groupingBy(Order::customer, summingLong(Order::amount)))
    .entrySet().stream()
    .sorted(Map.Entry.<String, Long>comparingByValue().reversed()
            .thenComparing(Map.Entry.comparingByKey()))
    .limit(2)
    .toList();
// [an=320, binh=300]

Map<String, Long> skuOrders = orders.stream()
    .flatMap(o -> o.skus().stream().distinct())          // distinct within each order
    .collect(groupingBy(Function.identity(), TreeMap::new, counting()));
// {A=3, B=3, C=1, D=1}
```
Common mistakes: putting `distinct()` after the `flatMap` leaves each SKU only once; forgetting `thenComparing` makes the tie order depend on the `HashMap`. The `<String, Long>` type witness is needed because `.reversed()` stops the compiler from inferring the types.
::::

### 2. Word count without side effects

**Task:** legacy code counts words with an outside `HashMap` and `forEach` (`lines.forEach(l -> ... map.merge(w, 1, Integer::sum))`). Rewrite it without side effects, case-insensitive, ignoring punctuation, returning the 3 most frequent words (ties alphabetical). Data: `"the cat sat"`, `"The dog sat"`, `"a cat, a dog!"`.

::::deep[Solution 2: flatMap lines into words, then groupingBy counting]
```java
List<String> top3 = lines.stream()
    .flatMap(l -> Arrays.stream(l.toLowerCase().split("\\W+")))
    .filter(w -> !w.isBlank())
    .collect(groupingBy(Function.identity(), counting()))
    .entrySet().stream()
    .sorted(Map.Entry.<String, Long>comparingByValue().reversed()
            .thenComparing(Map.Entry.comparingByKey()))
    .limit(3)
    .map(e -> e.getKey() + "=" + e.getValue())
    .toList();
// [a=2, cat=2, dog=2]   (sat and the also appear twice, cut alphabetically)
```
The `filter` is needed because `split` can produce empty strings. The old `forEach` + `map.merge` version breaks once someone adds `.parallel()` (`HashMap` is not thread-safe); the `groupingBy` version is safe because each thread fills its own map before they are combined.
::::

## Remember

- Explain why a pipeline without a terminal operation runs nothing, and why `findFirst` doesn't read the whole source.
- Tell apart `map` and `flatMap`, stateless and stateful operations, `toList()` and `Collectors.toList()`.
- Write a `groupingBy` with a downstream collector, and a `toMap` with a merge function, and say why it needs one.
- Know when `parallel()` makes things slower or wrong, and why it doesn't belong in a request handler.
- Name at least four traps: side effects, `peek`, reusing a stream, eager `orElse`, checked exceptions.

## Interview questions

### Junior

:::interview[What is the difference between `map` and `flatMap`?]{level=junior}
**`map` turns each element into exactly one element; `flatMap` turns each element into a stream (zero, one or many elements) and flattens those streams into one.**

For example, `orders.map(Order::skus)` gives a `Stream<List<String>>`, while `orders.flatMap(o -> o.skus().stream())` gives a `Stream<String>`. `flatMap` also filters and transforms in one step: return `Stream.empty()` for elements you want to drop. On `Optional`, `flatMap` avoids `Optional<Optional<T>>`.
:::

:::interview[How do intermediate and terminal operations differ?]{level=junior}
**Intermediate operations (`filter`, `map`, `sorted`) return a new stream and are lazy, nothing runs yet; terminal operations (`collect`, `count`, `findFirst`) produce a result and trigger the whole pipeline.**

A stream has exactly one terminal operation; calling another throws `IllegalStateException`. Intermediate operations are further split into stateless and stateful (`sorted`, `distinct`).
:::

:::interview[What is a functional interface? Name the built-in ones you use most.]{level=junior}
**An interface with exactly one abstract method; a lambda or method reference is a compact instance of one, so a lambda can only appear where a functional interface is expected.**

`Function<T, R>` transforms (`map`), `Predicate<T>` returns a boolean (`filter`), `Supplier<T>` produces a value from nothing (`orElseGet`), `Consumer<T>` takes a value and returns nothing (`forEach`), `UnaryOperator<T>` has the same input and output type (`replaceAll`). `default` and `static` methods, and methods matching `Object`'s (like `equals`), don't count. `@FunctionalInterface` is optional but makes the compiler complain if someone adds a second abstract method. The same lambda can become a `Runnable` or a `Supplier` depending on the target type (target typing).
:::

:::interview[What kinds of method reference are there? When should you prefer one over a lambda?]{level=junior}
**Four: a static method (`Integer::parseInt`), a method on a specific object (`System.out::println`), a method on the parameter itself (`String::length`), and a constructor (`ArrayList::new`).**

Use one when the lambda only forwards its arguments to a single existing method: `map(User::email)` reads better than `map(u -> u.email())`. Keep the lambda when there's extra logic, when arguments need reordering, or when the reference is ambiguous because the method has many overloads. Remember that a bound reference like `config.prefix()::concat` evaluates `config.prefix()` once when it's created, while a lambda re-evaluates it on every call.
:::

### Mid

:::interview[Why are streams lazy? What do you actually gain?]{level=mid}
**Laziness lets the stream fuse every step into one pass, stop as soon as it has the answer, and handle infinite sources.**

Each element goes through `filter` → `map` before the next one starts, so no intermediate list is created. `findFirst` after a `filter` stops at the first match. The exception is stateful operations like `sorted`, which must read the whole source.
:::

:::interview[What happens when `Collectors.toMap` meets a duplicate key? How do you handle it?]{level=mid}
**It throws `IllegalStateException: Duplicate key ...`. Pass a merge function as the third argument, or use `groupingBy` if you really want to keep all values.**

For example, `toMap(Order::customer, Order::amount, Math::max)` keeps each customer's largest order; `Long::sum` adds them up; `(a, b) -> a` keeps the first. The fourth argument chooses the map type (`LinkedHashMap::new` to keep order). Also, a `null` value makes `toMap` throw `NullPointerException`.
:::

:::interview[How does `Stream.toList()` differ from `collect(Collectors.toList())`? Is a bulk replace safe?]{level=mid}
**`Stream.toList()` returns an unmodifiable list; `Collectors.toList()` currently returns a mutable `ArrayList` (though that's not specified). A bulk replace is not safe if any caller does `add`/`remove` on the result.**

The failure is an `UnsupportedOperationException` at runtime, not a compile error. `toList()` still accepts `null`, while `toUnmodifiableList()` doesn't. When migrating, find the places that modify the result, or use `toCollection(ArrayList::new)` where you need mutability.
:::

:::interview[How do you use `Optional` well? How does `orElse` differ from `orElseGet`? Why not use it as a field or parameter?]{level=mid}
**`Optional` is a return type that says "there may be no result"; `orElse(x)` always evaluates `x`, `orElseGet(supplier)` only does when it's empty.**

- `findUser(id).orElse(createGuest())` still calls `createGuest()` even when the user is found; for expensive values or side effects use `orElseGet`. If empty is an error, `orElseThrow(...)`.
- Fields: `Optional` isn't `Serializable`, adds an object per field, and JPA and Jackson handle it awkwardly; keep the field nullable and return `Optional` from the getter if you want.
- Parameters: callers can still pass `null`, so the method has to check both `null` and empty; use an overload or a documented nullable parameter.
- Don't return `Optional<List<T>>`, return an empty list. `isPresent()` + `get()` is just a longer `!= null`; use `map`, `filter`, `ifPresentOrElse`.
:::

:::interview[How do `reduce` and `collect` differ? How is a Stream different from a Collection, and can you reuse one? `findFirst` or `findAny`?]{level=mid}
**`reduce` combines elements into a new value with an associative, immutable operation (sum, max); `collect` pours elements into a mutable container (a list, a map, a `StringBuilder`).**

- Using `reduce` to concatenate strings or add to a list creates a new object at every step (string concatenation becomes O(n²)) or breaks in parallel; that's the job of `collect` and `joining`.
- A Collection holds data and can be iterated any number of times. A Stream is a lazy pipeline over a source and is **single use**: a second terminal operation throws `IllegalStateException: stream has already been operated upon or closed`. Need it again? Create a new stream, e.g. through a `Supplier<Stream<T>>`.
- `findFirst` respects encounter order; `findAny` may return any element and is faster on parallel streams because it doesn't wait for the first chunk. Sequential streams usually return the same thing, but don't rely on it.
:::

### Senior

:::interview[When would you use parallel streams in a backend, and when not?]{level=senior}
**Almost never on the request path. I'd only consider them for CPU-bound batch work on large data, with a source that splits well, no side effects, and after measuring.**

All parallel streams share `ForkJoinPool.commonPool()`, so one heavy request slows the others, and I/O inside a lambda blocks the pool's few threads. On 1,000 elements I measured the parallel version about 40 times slower because of the splitting overhead. Parallel I/O goes on a bounded executor or virtual threads; large batch jobs are usually better split at the job level (several workers, several partitions).
:::

:::interview[Are streams slower than `for` loops? What do you tell a team that wants to ban streams for performance?]{level=senior}
**Slightly slower in a very hot loop (about 1.5 times in my rough measurement), but boxing is the main cost (about 2.4 times). In typical backend code the gap is far smaller than one DB call, so a ban isn't worth it.**

I'd propose: use streams by default for readability; use `IntStream`/`mapToLong` for large volumes; rewrite as a `for` loop only when a profiler (async-profiler, JFR) shows that exact spot is hot, and prove the gain with JMH, not `System.nanoTime`.
:::

## Useful phrases for interviews

- "Intermediate operations are lazy; nothing runs until a terminal operation pulls the data through."
- "`findFirst` short-circuits, so the rest of the source is never read."
- "`sorted` is a stateful operation, so it has to consume the whole source first."
- "I pass `summingLong` as the downstream collector to `groupingBy`."
- "Without a merge function, `toMap` throws on the first duplicate key."
- "`Stream.toList()` is unmodifiable, so a blind replace of `Collectors.toList()` can break callers at runtime."
- "In my rough benchmark, boxing was the main cost, not the stream itself."
- "Parallel streams share the common pool, so I keep them off the request path."
- "Lambdas in a stream should be free of side effects; let the collector do the combining."
- "The reduce operator must be associative, or the parallel result is wrong."

---

Self-compiled notes from official documentation and hands-on practice.
