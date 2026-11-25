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

The Stream API is in almost every Java service, and it is also where many hard-to-see bugs come from: `toMap` blowing up on a duplicate key, `parallelStream` corrupting a list, `peek` never running. This post helps you read a pipeline the way the JVM runs it, pick the right collector, and know when a plain `for` loop is better. Lambda basics are in [Nested classes and lambdas](/en/posts/nested-class-va-lambda).

:::summary
- A functional interface has exactly **one** abstract method; lambdas and method references are short instances of it.
- Pipeline = source → intermediate (lazy) → **one** terminal operation; no terminal operation, nothing runs.
- Elements travel **one at a time** through the chain, so `findFirst`, `anyMatch` and `limit` can stop early.
- `Stream.toList()` returns an **unmodifiable** list; `Collectors.toList()` promises no type.
- `toMap` throws `IllegalStateException` on a duplicate key; consider the third argument, the merge function.
- Trap #1: side effects in lambdas, especially with `parallel()`: 100,000 elements became 21,630.
- Boxing is a real cost: `Stream<Long>` + `reduce` was about 2.4 times slower than `IntStream`.

**Picture it:** a factory line: installing the belts (intermediate operations) runs nothing; pressing the button at the end (terminal) sends each item through the stations.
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

**Key idea:** an interface with exactly one abstract method (plus any `default` and `static` methods); any lambda matching that signature is a valid instance.

| Interface | Signature | Use it for |
| --- | --- | --- |
| `Function<T, R>` | `R apply(T)` | Transforming (`map`) |
| `Predicate<T>` | `boolean test(T)` | Filtering (`filter`) |
| `Consumer<T>` | `void accept(T)` | `forEach` |
| `Supplier<T>` | `T get()` | Producing a value lazily (`orElseGet`) |
| `BinaryOperator<T>` | `T apply(T, T)` | `reduce` |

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

::::deep[The other interfaces in java.util.function]
`@FunctionalInterface` is optional but worth writing: the compiler stops anyone from adding a second abstract method. `java.util.function` covers most cases.

| Interface | Signature | Use it for |
| --- | --- | --- |
| `Predicate<T>` | `boolean test(T)` | with `and`, `or`, `negate`, `Predicate.not` |
| `Consumer<T>` | `void accept(T)` | Doing something with a value |
| `Supplier<T>` | `T get()` | factories |
| `UnaryOperator<T>` / `BinaryOperator<T>` | `T apply(T)` / `T apply(T, T)` | Same type in and out; `reduce` takes a `BinaryOperator` |
| `BiFunction<T, U, R>` | `R apply(T, U)` | Two arguments, like the remapping function of `Map.merge` |
| `IntFunction`, `ToLongFunction`, `IntPredicate`… | primitive variants | Avoiding boxing (see section 6) |
::::

## 2. Lambdas and method references

**Key idea:** lambdas in a stream should be **pure functions** (the result depends only on the input, no outside state changes); when one only calls an existing method, use a method reference.

| Kind | Example | Equivalent lambda |
| --- | --- | --- |
| Static method | `Integer::parseInt` | `s -> Integer.parseInt(s)` |
| Instance method of a particular object (bound) | `prefix::concat` | `s -> prefix.concat(s)` |
| Instance method of the first argument (unbound) | `String::length` | `s -> s.length()` |
| Constructor | `ArrayList::new` | `() -> new ArrayList<>()` |

:::pitfall[A bound method reference evaluates its object at creation, a lambda at each call]{level=mid}
`config.prefix()::concat` calls `config.prefix()` **once**, at creation; if it returns `null`, you get a `NullPointerException` on that very line. The lambda `s -> config.prefix().concat(s)` calls it again on every invocation.
:::

::::deep[this, capture, and when a bound reference differs from a lambda]
- A lambda is not a short anonymous class: `this` refers to the enclosing class, and it can only capture effectively final local variables (it gets a copy of the value). Details in [the nested classes and lambdas post](/en/posts/nested-class-va-lambda).
- I ran the `null` case above. The two are not equivalent when the source object can change or be `null`.
::::

## 3. The stream pipeline: source, intermediate, terminal

**Key idea:** intermediate operations only **describe** the work; the terminal operation pulls the data through, each element down the whole chain, so short-circuiting can stop early.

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

`"ccc"` and `"dddd"` are never read. Laziness lets you use infinite sources (`Stream.iterate`) as long as there is a `limit` or `takeWhile`.

| Group | Examples |
| --- | --- |
| Stateless intermediate | `filter`, `map`, `flatMap`, `peek` |
| Stateful intermediate | `sorted`, `distinct`, `limit`, `skip`: `sorted` reads the **whole** source |
| Short-circuiting terminal | `findFirst`, `findAny`, `anyMatch`, `allMatch`, `noneMatch` |
| Ordinary terminal | `collect`, `reduce`, `count`, `forEach`, `toList` |

:::pitfall[`sorted` or `distinct` on an infinite stream hangs the program]{level=mid}
`Stream.iterate(1, x -> x + 1).sorted().limit(5)` never finishes. Put `limit` **before** it, or use `Stream.iterate(seed, hasNext, next)`, which has a stop condition.
:::

::::deep[What laziness buys and what stateful means]
- Laziness fuses all steps into one pass and allows stopping early.
- Stateless operations handle each element independently; stateful ones must remember elements seen, and `sorted` reads the whole source before emitting the first element. Short-circuiting stops as soon as the answer is known; ordinary terminals read everything.
::::

## 4. Common operations

**Key idea:** `map` is one to one; `flatMap` turns one element into **a stream** and flattens it; `reduce` folds into one value, `collect` into a container.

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

`reduce(identity, op)` needs an **associative** `op` (`(a op b) op c == a op (b op c)`) and a neutral `identity`, or the parallel version is wrong. Addition, multiplication and `max` are associative; subtraction is not.

### 4.1. Collectors: groupingBy, partitioningBy, toMap, joining

**Key idea:** `groupingBy` splits by a key and takes a "downstream collector" to fold each group; `toMap` must say what happens when keys collide.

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
Tests with one order per customer pass; production meets a customer with two orders and throws `IllegalStateException`. If the key isn't surely unique, pass a merge function (`Math::max`, `Long::sum`) or use `groupingBy`.
:::

| Collector | Modifiable | `null` |
| --- | --- | --- |
| **`Stream.toList()`** (Java 16) | No (`add` throws `UnsupportedOperationException`) | Allowed |
| **`Collectors.toList()`** | Currently an `ArrayList`, but not promised | Allowed |
| **`Collectors.toUnmodifiableList()`** (Java 10) | No | Rejected (`NullPointerException`) |

::::deep[toMap with null values and picking a list collector]
- `groupingBy` gives `Map<K, List<V>>` by default; `toMap` keeps exactly one value per key.
- `toMap` also throws `NullPointerException` if a **value** is `null` (it uses `Map.merge`). Every time you write `toMap`, ask: is the key really unique?
- `Stream.toList()` is short, the default for read-only results.
- The Javadoc of `Collectors.toList()` promises nothing about type, mutability or thread safety. If you need to modify it, say so with `toCollection(ArrayList::new)`.
::::

## 5. Optional done right

**Key idea:** `Optional` is a **return type** for "there may be no result"; not for fields, parameters or collection elements, and no `get()` unless you're sure.

```java
String customer = orders.stream()
    .filter(o -> o.amount() > 250).findFirst()
    .map(Order::customer)
    .orElse("none");                                    // binh
```

| Write | When |
| --- | --- |
| `orElse(x)` | `x` is cheap: it is **always** evaluated, even when a value is present |
| `orElseGet(() -> x)` | `x` is costly (a DB query, a big object): evaluated only when empty |
| `orElseThrow(() -> new OrderNotFoundException(id))` | A missing value is a business error |
| `map`, `filter`, `ifPresentOrElse` | Instead of `isPresent()` + `get()` |

::::deep[orElse measured, and Optional in entities]
- I ran `Optional.of("cached").orElse(expensive())` and `expensive()` was still called.
- `isPresent()` + `get()` is just a longer `if (x != null)`. An empty collection beats `Optional<List<T>>`.

:::til[Spring Data returns `Optional` from `findById`, but `Optional` doesn't belong in JPA entities or DTOs]{level=junior}
`Optional` is not `Serializable` and was designed as a return type (per Brian Goetz, the API's architect). `Optional` fields in an entity or DTO make JPA and Jackson awkward; keep the field nullable and return `Optional` from a getter if needed.
:::
::::

## 6. Primitive streams and the cost of boxing

**Key idea:** a `Stream<Integer>` holds objects and each step may box; `IntStream`, `LongStream` and `DoubleStream` work directly on primitives.

Sum of squares of the even numbers in 10 million ints, JDK 21 (rough measurement, not JMH):

| Version | Median (ms) |
| --- | --- |
| `for` loop over `int[]` | ~21 |
| `IntStream` over `int[]` | ~30 |
| `Stream<Integer>` → `map` to `Long` + `reduce(0L, Long::sum)` | ~73 |
| Parallel `IntStream` (10 cores) | ~6 |

The biggest gap comes from **boxing** (73 versus 30), not the stream. Choose for readability; reach for `mapToLong`/`IntStream` when the data is large.

::::deep[The benchmark code and how to read it]
Apple M4 with 10 cores, median of 15 runs after 15 warm-up runs, measured with `System.nanoTime`, only good for orders of magnitude. Primitive streams come with `sum`, `average` and `summaryStatistics`; boxing allocates new `Integer` objects and reads through pointers.

| Version | Median (ms) |
| --- | --- |
| `for` loop over `List<Integer>` | ~28–34 |
| `Stream<Integer>` + `mapToLong` + `sum` | ~28–32 |

The `for` loop is about 1.5 times faster than the stream in a very hot loop. With a few hundred elements and some I/O per element, this difference is noise next to one DB query.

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

**Key idea:** `parallel()` runs on `ForkJoinPool.commonPool()`, shared by the whole JVM; it only pays off with large data, CPU-heavy work, a source that splits well, and no side effects.

1,000 elements: ~0.4 µs per call sequential, ~16 µs parallel. With 10 million elements it flips (~6 ms versus ~30 ms).

| Don't use it | Why |
| --- | --- |
| **Inside a request handler** | One heavy request takes over the `commonPool` and slows the others |
| **With I/O or blocking calls** | Pool threads get blocked; use a dedicated executor or virtual threads ([ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread)) |
| **Badly splitting source** or **you need order** | `LinkedList`, `Stream.iterate`; `forEachOrdered`, `limit` lose most of the gain |

:::pitfall[Writing to an outside collection from a parallel stream lambda loses data]{level=senior}
```java
List<Integer> unsafe = new ArrayList<>();
IntStream.range(0, 100_000).parallel().forEach(unsafe::add);
// my run: size = 21630; other runs throw ArrayIndexOutOfBoundsException
List<Integer> safe = IntStream.range(0, 100_000).parallel().boxed().toList();   // 100000
```
`ArrayList` is not thread-safe, and nothing warns you. Let the stream combine the results (`toList`, `collect`). Related: [race conditions](/en/posts/race-condition-volatile-deadlock).
:::

::::deep[Parallel stream details]
- The `commonPool` has cores - 1 threads by default. Parallel splits the source and combines the results; with few elements, the cost of splitting is larger than the work itself.
- The `commonPool` has few threads, so HTTP calls or DB queries in the lambda are a bad idea.
- `Collections.synchronizedList` is correct, but the parallelism is gone. Side effects in a sequential stream also break the day someone adds `.parallel()`.
::::

## 8. Other common traps

**Key idea:** a stream can be used only once, `peek` is not guaranteed to run, lambdas can't throw checked exceptions; all three compile fine.

- **Reusing a stream** throws `IllegalStateException: stream has already been operated upon or closed`: return a collection, or a `Supplier<Stream<T>>`.
- **Ordering**: `groupingBy` returns a `HashMap` by default; pass `TreeMap::new` when order matters.

:::pitfall[`peek` is not a place for logic: it may not run]{level=mid}
`List.of(1, 2, 3).stream().peek(System.out::println).count()` prints **nothing** on JDK 21 and returns 3. Don't use `peek` for business logging, sending events or mutating objects.
:::

:::pitfall[Checked exceptions in lambdas: don't swallow them]{level=mid}
`map(Files::readString)` doesn't compile. Don't `catch` and `return null`; wrap it in an `UncheckedIOException` that keeps the cause.
:::

::::deep[A helper to wrap checked exceptions and drop bad elements with flatMap]
- Don't store a `Stream` in a field or return one to be consumed several times.
- `peek`: since Java 9, `count()` knows the source size and skips the whole pipeline; add a `filter` and `peek` runs again. The Javadoc says `peek` exists "mainly to support debugging".
- `Function.apply` declares no `throws`. If the business allows dropping bad elements, return `Stream.empty()` via `flatMap`.
- Checked versus unchecked is covered in [the exceptions post](/en/posts/exception-trong-java).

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
- **Stream**: filter, group, count, join; reads like a description of the result, easy to parallelise.
- **`for` loop**: early exit on several conditions, checked exceptions, updating several variables, a very hot loop over a primitive array.
:::

::::deep[How to choose]
Streams need fewer temporary variables. A `for` loop fits complex `break`/`continue`. The criterion is whether a reviewer understands it in a few seconds, not the line count.
::::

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

- [ ] A pipeline without a terminal operation runs nothing; `findFirst` doesn't read the whole source.
- [ ] Tell apart `map`/`flatMap`, stateless/stateful, `toList()`/`Collectors.toList()`.
- [ ] Write a `groupingBy` with a downstream collector and a `toMap` with a merge function.
- [ ] Boxing is the main cost; use `IntStream`/`mapToLong` on large data.
- [ ] Know when `parallel()` is slower or wrong; keep it out of request handlers.
- [ ] Name the traps: side effects, `peek`, reusing a stream, eager `orElse`, checked exceptions.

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
