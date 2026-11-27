---
title: "Java generics: type safety, wildcards, PECS and type erasure"
description: "Generics move type errors from runtime to compile time, but Java erases type arguments once it has checked them. Invariance, wildcards and the PECS rule, type erasure, raw types, type tokens like Jackson's TypeReference, and how to review generic signatures written by AI."
date: 2026-11-17
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [generics, wildcard, pecs, type-erasure, invariance, type-token]
---

:::summary
```mermaid
flowchart LR
  C["Compile: full type check"] --> E["Erasure: type arguments dropped"]
  E --> R["Runtime: List#lt;String#gt; = List#lt;Integer#gt;"]
  R --> T["Need the type at runtime: pass a type token"]
  C --> P["PECS: read extends, write super"]
```

- Generics move type errors to compile time; with no unchecked warnings, the casts the compiler inserts never fail.
- Generics are **invariant**: `List<Integer>` isn't a `List<Number>`; arrays are covariant and throw `ArrayStoreException` at runtime.
- PECS: a parameter you only read from takes `? extends T`, one you only write to takes `? super T`, one you do both with takes `T`.
- After checking, Java erases type arguments from objects (type erasure); declarations in the `.class` file keep them.
- Raw types and `List.class` make `ClassCastException` blow up where you read, far from the mistake; if you need the type at runtime, pass a type token.

**Read on if:** you write APIs that take collections, deserialize JSON into a `List<T>`, or are about to review generic signatures an AI wrote.
:::

::::sheet
### Why generics
Without generics, putting in the wrong type only shows up **at runtime**. With generics, the compiler stops it **at compile time** and inserts casts that always succeed.

```java
List names = new ArrayList();      // raw type
names.add(42);                     // no complaint
String s = (String) names.get(0); // ClassCastException

List<String> safe = new ArrayList<>();
// safe.add(42);                   // compile error
String first = safe.get(0);        // no cast needed
```

### Generic classes, generic methods, terms
Put the type parameter on the **class** when the type is object state; on the **method** when it belongs to one call. Static methods can't see the class's `T`.

- `T` in `class Box<T>`: type parameter; `String` in `Box<String>`: type argument
- `Box<String>`: parameterized type; bare `Box`: raw type
- `new Box<>(...)`: diamond, inferred from the left side
- Bound `<T extends X>`: always `extends`, multiple bounds joined with `&`
- Generic method: `static <T> T first(List<T>)`, the type belongs to one call

### Invariance and wildcards
If `List<Integer>` were a `List<Number>`, you could put a `Double` into a list of integers. So generics are **invariant**; wildcards loosen that safely.

| Wildcard | Reads out | Accepts writes of |
| --- | --- | --- |
| `List<?>` | `Object` | Only `null` |
| `? extends Number` | `Number` | Only `null` |
| `? super Integer` | `Object` | `Integer` and subclasses |

### The PECS rule
**Producer Extends, Consumer Super** (Joshua Bloch, *Effective Java*). Ask: does the method **read** from the parameter or **write** to it?

```mermaid
flowchart TD
  Q{"What does the method do with the parameter?"}
  Q -->|"reads T out (producer)"| E["? extends T"]
  Q -->|"writes T in (consumer)"| S["? super T"]
  Q -->|"both"| T["T, no wildcard"]
```

```java
// Collections.copy
<T> void copy(List<? super T> dest,
              List<? extends T> src)
// List.sort: the comparator "consumes" elements
void sort(Comparator<? super E> c)
// Stream.map: input is a consumer, output a producer
<R> Stream<R> map(
    Function<? super T, ? extends R> mapper)
```

### Type erasure and what it forbids
The compiler checks types fully, then replaces `T` with its bound (or `Object`), inserts casts and generates bridge methods. The reason: **backward compatibility** with pre-Java 5 code.

| Can't do | Use instead |
| --- | --- |
| `List<int>` | `List<Integer>`, `IntStream`, `int[]` |
| `new T()` | `Supplier<T>` or `Class<T>` |
| `new T[n]` | `Array.newInstance`, `toArray(String[]::new)` |
| Overloads differing only in type arguments | Different method names |

### Raw types and heap pollution
A **raw type** switches off generic checking; the `ClassCastException` happens where you read, far from the bad write. Find the culprit with `Collections.checkedList(list, String.class)`.

### Getting the type back at runtime
Declarations (fields, methods, supertypes) stay in the `.class` file's `Signature` attribute. When you need the type at runtime, **pass the type in as a value**.

| Approach | Fits when |
| --- | --- |
| `Class<T>` | Creating arrays, `cast`, `isInstance` |
| `Supplier<T>` | You only need to create objects, no reflection |
| `new TypeReference<List<User>>() {}` | Deserializing JSON, HTTP clients |

### Interview points
- Is `List<Integer>` a `List<Number>`? → No, generics are invariant.
- Why can't you `add` to `? extends Number`? → The real type might be `List<Double>`.
- What is type erasure? → Types checked at compile time, type arguments removed from bytecode.
- Why no `new T()`? → The runtime doesn't know `T`; pass a `Supplier<T>`.
### Common mistakes
- `var list = new ArrayList<>()` gives `ArrayList<Object>`; adding anything compiles.
- `<T> total(List<Item<T>>)` rejects a mixed list of `Item<Integer>` and `Item<String>`.
- Returning `List<? extends Number>`, forcing callers to carry the wildcard everywhere.
- `readValue(json, List.class)` returns a list of `LinkedHashMap`, not `User`.
::::

::::lab
**Task:** Write a typed ledger and a typed event bus for MiniWallet (Phase 0, `wallet-core`, package `miniwallet.core.generics`), apply PECS, then watch a raw type poison a `List<Credit>`.

**Write yourself:** `Entry`, `Credit`, `Debit`, `Ledger`, `EventBus`, `GenericsDemo` · **Agent may help with:** the `WalletEvent` records, the test skeleton.

1. Create `sealed interface Entry` with `Money signedAmount()`, and two records `Credit` and `Debit` implementing it.
2. Write `Ledger.total(List<Entry> entries, String currency)`, call it with a `List<Credit>`, read the compiler error; change it to `List<? extends Entry>`.
3. Write `static <T> void copyInto(List<? extends T> src, List<? super T> dst)`; copy credits and debits into a `List<Entry>`, then into a `List<Object>`.
4. Write `EventBus.subscribe(Class<E> type, Consumer<? super E> handler)` and `publish(WalletEvent)`; a handler only receives the type it registered for.
5. Write `GenericsDemo` and `LedgerTest`, also registering a logging `Consumer<WalletEvent>`; run `mvn test`.

### What you should see
```text
GenericsDemo.java:13: error: incompatible types: List<Credit> cannot be converted to List<Entry>
total(credits) = 500.00 VND
total(debits)  = -150.00 VND
total(all)     = 350.00 VND, audit size 3
notify: transfer #1 300.00 VND
log: TransferCompleted[transferId=1, amount=300.00 VND]
alert: A insufficient funds
[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
```

### Break it
Write `legacyImport(List rows)` with a raw type, call `rows.add("A;500")`, and pass a `List<Credit>` to it. The compiler only warns `unchecked call to add(E)`, the list holds 2 elements, and the failure appears somewhere else: `ClassCastException: class java.lang.String cannot be cast to class miniwallet.core.generics.Entry` at `Ledger.java:13`.

### Questions the agent asks you
- Why is `List<Credit>` not a `List<Entry>`, while `Credit[]` is an `Entry[]`?
- In `EventBus`, what is `type.cast` for when the type has been erased?
- Does `copyInto` need the type parameter `T`, or is `List<?>` enough?
::::

## 1. The real problem

A reconciliation job reads 12,000 orders with `objectMapper.readValue(json, List.class)` and assigns them to a `List<Order>`. It compiles with one unchecked warning, and the test with an empty list stays green. In production, `orders.get(0).total()` throws `ClassCastException: LinkedHashMap cannot be cast to Order`, three calls away from the parsing.

## 2. Why type errors survive until runtime

**Key idea:** the compiler checks types and then erases type arguments from objects; anything that slips past compile time (raw types, unchecked casts) is checked by nobody at runtime.

```mermaid
flowchart TD
  S["List#lt;Order#gt; in source"] --> K["javac checks types"]
  K --> X["Drops type arguments, inserts casts where you read"]
  X --> RT["Runtime only sees a List of Object"]
  L["List.class, raw type, unchecked cast"] -.->|"bypass the check"| RT
  RT --> CCE["ClassCastException at get(), not at add()"]
```

Languages differ on two points:

| Language | Types still there at runtime? | Relation between `List<Child>` and `List<Parent>` |
| --- | --- | --- |
| Java | No (erasure); only declarations stay in the `.class` | Invariant; loosened with use-site wildcards (`? extends`, `? super`) |
| C# | Yes (reified): reflection can read the type argument | Invariant; interfaces declare `out T`, `in T` |
| Kotlin | Not on the JVM; `reified` only in `inline` functions | Declared `out T`, `in T` on the class itself |
| TypeScript | No: all types are erased when compiling to JavaScript | Structural checks |
| Go (since 1.18) | Yes: `Box[int]` is its own type, visible to `reflect` | No inheritance between generic types |

This bug exists wherever types are erased, such as JSON cast to `User[]` in TypeScript. The fix is the same: check at the boundary, where the data comes in.

## 3. Mental model

**Key idea:** ask two questions. Does this parameter **supply** or **receive** data (PECS)? And does the code need the type **at runtime**; if so, the type must be passed in as a value.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| `T` on the class (`Cache<K, V>`) | the type is object state, shared by many methods | only one method uses it; move `<T>` down to the method |
| `T` on a method | it links several positions: input and output, two parameters of the same type | `T` appears once; a wildcard is shorter |
| `? extends T` | the parameter is only read from (producer) | you need `add`; return types |
| `? super T` | the parameter only receives values (consumer), comparators, callbacks | you need to read out exactly `T` |
| `List<?>` | the element type doesn't matter: `size`, `clear`, printing | you need to write; use a `<T>` helper (wildcard capture) |
| Type token (`Class<T>`, `TypeReference`) | creating objects or arrays, deserializing JSON | compile-time checking is all you need |
| Raw type | the class literal `List.class`, old pre-generic libraries | any new code |

## 4. In Java

**Key idea:** four lines to know by heart: invariance, PECS, erasure and type tokens.

```java
List<Integer> ints = List.of(1, 2, 3);
// List<Number> nums = ints;            // compile error: generics are invariant

// PECS: src supplies (extends), dest receives (super)
static <T> void copyInto(Collection<? super T> dest, Collection<? extends T> src) {
    for (T item : src) dest.add(item);
}
List<Number> numbers = new ArrayList<>();
copyInto(numbers, ints);                // T = Integer -> [1, 2, 3]

// Erasure: at runtime both lists have the same class
new ArrayList<String>().getClass() == new ArrayList<Integer>().getClass();   // true

// Need the type at runtime: pass it in as a value (mind the {})
List<Order> orders = objectMapper.readValue(json, new TypeReference<List<Order>>() {});
```

Other languages: C# can ask `typeof(T)` at runtime; Kotlin uses `inline fun <reified T>`; TypeScript needs a runtime validation library such as Zod. The code in this post was run on JDK 21.

::::deep[Generic classes, generic methods, terms and naming conventions]
If the type is object state, put it on the class; if it only matters for one call, put it on the method. You should know basic [OOP](/en/posts/lap-trinh-huong-doi-tuong) and [Collections](/en/posts/java-collections-list-set-map).

Before Java 5, collections only held `Object`. Old code uses **raw types** (a generic type written without `<>`, treated as holding `Object`):

```java
List names = new ArrayList();
names.add("Alice");
names.add(42);                     // the compiler doesn't object

for (Object o : names) {
    String s = (String) o;         // ClassCastException on the second element
    System.out.println(s.toUpperCase());
}
```

With generics:

```java
List<String> names = new ArrayList<>();
names.add("Alice");
// names.add(42);                  // compile error: int is not a String
String first = names.get(0);       // no cast needed
```

A **type parameter** is declared after the class name and used like a normal type inside:

```java
public final class Box<T> {
    private T value;

    public Box(T value) { this.value = value; }

    public T get() { return value; }
    public void set(T value) { this.value = value; }

    // a generic method inside a generic class: it has its own type parameter R
    public <R> Box<R> map(Function<? super T, ? extends R> mapper) {
        return new Box<>(mapper.apply(value));
    }
}

Box<String> name = new Box<>("hello");
Box<Integer> length = name.map(String::length);   // Box[5]
```

| Written | Called |
| --- | --- |
| `T` in `class Box<T>` | **type parameter** |
| `String` in `Box<String>` | **type argument** |
| `Box<String>` / `Box` without `<>` | **parameterized type** / **raw type** |
| `new Box<>(...)` | **diamond operator** (Java 7), infers the type argument from the left side |

Several type parameters are separated by commas: `Map<K, V>`, `Pair<A, B>`.

A generic method declares its own type parameter **before the return type**, whether or not the enclosing class is generic:

```java
public final class Lists {
    private Lists() {}

    public static <T> T firstOrNull(List<T> list) {
        return list.isEmpty() ? null : list.get(0);
    }
}

String s = Lists.firstOrNull(List.of("a", "b"));        // T is inferred as String
String t = Lists.<String>firstOrNull(List.of("x"));     // explicit (type witness)
```

The compiler usually works out `T` itself (**type inference**) from the arguments and the target type. A type witness like `Lists.<String>firstOrNull(...)` is only needed when inference is ambiguous.

:::tradeoff[Type parameter on the class or on the method]{level=mid}
- **On the class** (`class Cache<K, V>`): the type is object state, shared by many methods that must agree. Each instance is bound to one set of type arguments.
- **On the method** (`static <T> T firstOrNull(List<T>)`): the type only matters for one call, especially for `static` methods (which can't see the class's type parameters).
- Signs it's misplaced: the class has `<T>` but only one method uses it, or you have to create a `Util<String>` just to call a utility. Move `T` down to the method.
:::

Printing every element of an array of any type:

```java
public static <T> void printArray(T[] arr) {
    for (T e : arr) System.out.print(e + " ");
    System.out.println();
}

printArray(new String[] {"Alice", "Bob"});   // Alice Bob
printArray(new Integer[] {1, 2, 3});         // 1 2 3
```

:::pitfall[`<T> void printArray(T[] arr)` doesn't accept `int[]`]{level=junior}
`T` can only be a reference type, so `printArray(new int[] {1, 2, 3})` fails to compile (`method printArray cannot be applied to given types`): `int[]` isn't `T[]` for any `T`. Autoboxing doesn't apply to whole arrays.

To support primitive arrays, write separate overloads (`printArray(int[] arr)`), which is why `Arrays.toString` has 9 overloads. Or take an `Object` and handle it with `java.lang.reflect.Array`.
:::

Naming: one capital letter so it can't be confused with a real class. Longer names are fine when they're clear (`ID` in `JpaRepository<T, ID>`), as long as they don't clash with a real class.

| Letter | Usual meaning | JDK example |
| --- | --- | --- |
| `T` | Type | `Optional<T>`, `Supplier<T>` |
| `E` | Element | `List<E>`, `Set<E>` |
| `K`, `V` | Key, Value | `Map<K, V>` |
| `R` | Result (return type) | `Function<T, R>` |
| `N` | Number | rare |
| `S`, `U` | 2nd and 3rd types | `BiFunction<T, U, R>` |

Trap: the diamond infers from the left side, and in `var list = new ArrayList<>();` the left side has no type, so you get `ArrayList<Object>` and both `list.add(1); list.add("oops");` compile. With `var`, put the type on the right: `var list = new ArrayList<String>();`.

What generics buy you:

| Benefit | Meaning |
| --- | --- |
| Early errors | Type errors show up while you type, not while customers are using the system |
| No manual casts | The compiler inserts casts; with no unchecked warnings, they never fail |
| Controlled reuse | One `Box<T>`, `Repository<T, ID>`, `sort` for every type, instead of copied code or `Object` |

Generics don't make bytecode faster or safer: the casts are still there, the compiler just generates them.
::::

::::deep[Bounded type parameters and `max` with `Comparable<? super T>`]
A bound `<T extends X>` forces `T` to be a subtype of `X`, and in return lets you call `X`'s methods. A bare `T` only offers `Object`'s methods.

```java
// T must be Number or a subclass -> doubleValue() is available
static <T extends Number> double sumOf(List<T> values) {
    double total = 0;
    for (T v : values) total += v.doubleValue();
    return total;
}
```

- The keyword is always `extends`, even when the bound is an interface (`<T extends Comparable<T>>`).
- **Multiple bounds** use `&`, at most one class, and the class comes first: `<T extends Number & Comparable<T>>`.
- **Recursive bound**: the bound mentions `T` itself, as in `Enum<E extends Enum<E>>` or comparison helpers.

The standard `max` uses `<T extends Comparable<? super T>>`, not `Comparable<T>`, so that it also accepts types inheriting `compareTo` from a parent. The signature mirrors `Collections.max`:

```java
static <T extends Comparable<? super T>> T max(Collection<? extends T> items) {
    Iterator<? extends T> it = items.iterator();
    T best = it.next();                      // throws NoSuchElementException if empty
    while (it.hasNext()) {
        T candidate = it.next();
        if (candidate.compareTo(best) > 0) best = candidate;
    }
    return best;
}
```

:::pitfall[`<T extends Comparable<T>>` rejects `List<LocalDate>`]{level=senior}
`LocalDate` doesn't implement `Comparable<LocalDate>`; it implements `Comparable<ChronoLocalDate>` (so it can compare with dates from other calendar systems). With `static <T extends Comparable<T>> T max(List<T> items)`, calling `max(dates)` on a `List<LocalDate>` fails to compile: the compiler needs `T = LocalDate` (from the list) and `T = ChronoLocalDate` (from the bound) at once.

Fix it with `<T extends Comparable<? super T>>`: `T` only has to be comparable with **some supertype** of itself. The same happens with any subclass that inherits `compareTo` from its parent, such as `java.sql.Timestamp` extending `java.util.Date`.
:::
::::

::::deep[Invariance and covariant arrays]
Generics are **invariant** (no subtyping by type argument) so that you can't put a `Double` into a list of integers:

```java
List<Integer> ints = new ArrayList<>(List.of(1, 2));
// List<Number> nums = ints;    // compile error: incompatible types
nums.add(3.14);                 // if the line above were allowed: Double is a Number, fine
Integer x = ints.get(2);        // but ints and nums are the same list -> ClassCastException
```

`List<A>` and `List<B>` have no subtype relation, whatever `A` and `B` are. To get one, use wildcards.

Arrays are the opposite: `Integer[]` is a subtype of `Number[]`, a Java 1.0 decision so that `Arrays.sort(Object[])` could be written. The price: the JVM checks every write and throws `ArrayStoreException` when it's wrong.

| | Array `T[]` | Generic `List<T>` |
| --- | --- | --- |
| Subtyping | Covariant: `Integer[]` is a subtype of `Number[]` | Invariant: `List<Integer>` is unrelated to `List<Number>` |
| Type info at runtime | Yes (reified) | No (erased) |
| A wrong write is caught | At runtime (`ArrayStoreException`) | At compile time |
| Primitive elements | Yes (`int[]`) | No (`List<Integer>`) |

:::pitfall[Covariant arrays hide type errors until runtime (`ArrayStoreException`)]{level=mid}
`Object[] arr = new String[2];` compiles, but `arr[0] = 1;` throws `ArrayStoreException` at runtime because the real array is a `String[]`. `List<Object> l = new ArrayList<String>();` is rejected at compile time, which is the main reason to prefer `List<T>` over `T[]` in APIs.
:::

:::tradeoff[Arrays or `List<T>` in an API]{level=mid}
- **Arrays**: hold primitives without boxing (`int[]` is compact and much faster than `List<Integer>`), and know their type at runtime. But they're covariant, you can't create `new T[]` or `new List<String>[]`, and they're always mutable.
- **`List<T>`**: type-safe at compile time, immutable versions (`List.of`), a rich API; in exchange, boxing for numbers and no type at runtime.
- Pick arrays for large numeric data, hot code and varargs; `List<T>` for most business APIs.
:::
::::

::::deep[Wildcards: `List<?>`, `? extends T`, `? super T` and wildcard capture]
The wildcard `?` means "some type I don't know exactly". Because of invariance, a sum method taking `List<Number>` rejects `List<Integer>`, even though reading numbers from it is perfectly safe. Wildcards remove that rigidity.

`List<?>` is the type-safe way to say "any list", for code that doesn't depend on the element type: `size()`, `isEmpty()`, `clear()`, `remove(...)`, reading elements as `Object`.

```java
static void printAll(Collection<?> items) {
    for (Object item : items) System.out.println(item);
}
```

You can't `add` to a `List<?>` (except `null`) because the compiler doesn't know the real type. Three things people mix up:

| | `List<Object>` | `List<?>` | `List` (raw) |
| --- | --- | --- | --- |
| Accepts a `List<String>` argument | No | Yes | Yes (with warnings on use) |
| `add("x")` | Yes, the list holds anything | No (only `add(null)`) | Yes, with an unchecked warning, and it can corrupt the list |
| Reading elements | `Object` | `Object` | `Object` |
| Type-safe | Yes | Yes | No |

To write into a `List<?>` (say, swapping two elements), use a **wildcard capture helper**: a private generic method that "captures" the unknown type as a named `T`.

```java
public static void swapFirstTwo(List<?> list) {
    swapHelper(list);                     // the compiler captures ? as T
}

private static <T> void swapHelper(List<T> list) {
    T first = list.get(0);
    list.set(0, list.get(1));
    list.set(1, first);
}
```

The public signature stays short and the implementation stays type-safe; `Collections.swap` and `Collections.reverse` use `List<?>` signatures this way.

| | `List<?>` | `<T> ... List<T>` |
| --- | --- | --- |
| Meaning | Some specific type, unknown | A specific type chosen by the caller, named `T` |
| Declaration | Nothing extra to declare | Must declare `<T>` before the return type (or on the class) |
| Defines a generic class | No (`class Box<?>` is invalid) | Yes |
| `add`/`set` elements | No (except `null`) | Yes, with values of type `T` |
| `remove`, `clear` | Yes | Yes |
| Reading elements | Gives `Object` | Gives `T`, no cast |
| Fits | Methods that only read or remove and don't care about the type | Methods that write, return, or link types across parameters |

`? extends T` lets you **read** `T` out but **not write** (except `null`). `List<? extends Number>` accepts `List<Number>`, `List<Integer>`, `List<Double>`...

```java
static double sum(Collection<? extends Number> numbers) {
    double total = 0;
    for (Number n : numbers) total += n.doubleValue();
    return total;
}

sum(List.of(1, 2, 3));          // List<Integer>: OK
sum(Set.of(1.5, 2.5));          // Set<Double>: OK

void broken(List<? extends Number> list) {
    // list.add(1);             // error: the list might be a List<Double>
}
```

The compiler only knows "a list of some subtype of `Number`": if it's really a `List<Double>`, adding an `Integer` would corrupt it, so only `null` is certainly valid.

`? super T` lets you **write** `T` (and subclasses) in, but **reading** only gives you `Object`. `List<? super Integer>` accepts `List<Integer>`, `List<Number>`, `List<Object>`.

```java
static void fillWithIndexes(List<? super Integer> out, int count) {
    for (int i = 0; i < count; i++) out.add(i);   // an Integer always fits
}

List<Object> sink = new ArrayList<>();
fillWithIndexes(sink, 3);                          // [0, 1, 2]

void readBack(List<? super Integer> list) {
    Object o = list.get(0);                        // OK
    // Integer i = list.get(0);                    // error: it might be a List<Object>
}
```

Picture it: `? extends Number` is a box labelled "some kind of number inside": what you take out is certainly a number, but you don't dare put anything in. `? super Integer` is a bin labelled "takes Integers": you can always drop one in, but what you take out is just "an object".
::::

::::deep[PECS in the JDK, the subtype diagram, and wildcard or `T`]
A parameter that **produces** `T` for you to read takes `? extends T`; one that **consumes** the `T` you write takes `? super T`; both takes `T`. With `copy(List<T> dest, List<T> src)`, the call `copyInto(numbers, ints)` from section 4 doesn't compile: no `T` is both `Number` and `Integer`. The JDK signature is `public static <T> void copy(List<? super T> dest, List<? extends T> src)`.

| API | Signature | Read with PECS |
| --- | --- | --- |
| `Collection.addAll` | `addAll(Collection<? extends E> c)` | `c` is a producer |
| `Collections.addAll` | `<T> addAll(Collection<? super T> c, T... elements)` | `c` is a consumer |
| `List.sort` | `sort(Comparator<? super E> c)` | the comparator "consumes" elements to compare them |
| `Stream.map` | `<R> map(Function<? super T, ? extends R> mapper)` | input is a consumer, output a producer |
| `Map.computeIfAbsent` | `computeIfAbsent(K key, Function<? super K, ? extends V> fn)` | same idea |

Thanks to `Comparator<? super E>`, a `Comparator<Object>` (comparing by `toString`) or a `Comparator<Number>` can sort a `List<Integer>`. Subtyping with wildcards (arrows point from subtype to supertype):

```mermaid
flowchart BT
  LI["List#lt;Integer#gt;"] --> EI["List#lt;? extends Integer#gt;"]
  EI --> EN["List#lt;? extends Number#gt;"]
  LN["List#lt;Number#gt;"] --> EN
  EN --> ANY["List#lt;?#gt;"]
  LN --> SN["List#lt;? super Number#gt;"]
  SN --> SI["List#lt;? super Integer#gt;"]
  LI --> SI
  SI --> ANY
```

`List<Integer>` and `List<Number>` aren't connected directly, but both are subtypes of `List<? extends Number>`.

:::tradeoff[Wildcard or type parameter in a method signature]{level=senior}
`static void printAll(List<?> list)` and `static <T> void printAll(List<T> list)` accept the same arguments.

| Situation | Pick |
| --- | --- |
| The type parameter appears **once** | Wildcard: shorter, and says "I don't care about the type" |
| It must **link** several positions (input and output, two parameters of the same type) or you need to write | `T` |
| Return type | **Never** a wildcard (`List<? extends Number> find()`): callers have to carry it everywhere |
| Want both | Public signature with a wildcard, implementation calling a `<T>` helper (wildcard capture) |
:::

The trade-off: wildcards let an API accept more arguments, but signatures get harder to read.

:::pitfall[`Collections.copy` doesn't grow the destination list]{level=mid}
`Collections.copy(dest, src)` overwrites with `set(i, ...)`; it never calls `add`. If `dest.size() < src.size()` it throws `IndexOutOfBoundsException: Source does not fit in dest`, even when `dest` is `new ArrayList<>(100)` (capacity 100, but size is still 0).

To copy into a new list, use `new ArrayList<>(src)` or `dest.addAll(src)`. `Collections.copy` only fits when you want to overwrite the start of a list that already has enough elements.
:::

:::til[A `List.of(...)` call can match `List<Number>` even though a `List<Integer>` variable can't]{level=mid}
With `static double total(List<Number> l)`, the call `total(List.of(1, 2))` compiles. That's Java 8+ target typing (the compiler infers the type from where the value is used): `List.of` has to return a `List<Number>` to match the parameter.

But `List<Integer> x = List.of(1, 2); total(x);` fails, because `x` already has a fixed type and generics are invariant. Don't let the first example convince you that a `List<Number>` signature is flexible enough; real APIs should still say `List<? extends Number>`.
:::
::::

::::deep[Type erasure: what the compiler does, `javap -c` bytecode, and why Java doesn't keep types like C#]
| Step | What javac does |
| --- | --- |
| 1 | Checks types with full generic information |
| 2 | Replaces type parameters with their **erasure**: the first bound (`<T extends Number>` becomes `Number`) or `Object`; `List<String>` becomes `List` |
| 3 | Inserts `checkcast` (a checked cast instruction) wherever a concrete type is needed |
| 4 | Generates **bridge methods** when needed to keep polymorphism working |

`String first(List<String> l) { return l.get(0); }` after compiling, viewed with `javap -c`:

```text
invokeinterface #7,  2   // InterfaceMethod java/util/List.get:(I)Ljava/lang/Object;
checkcast       #13      // class java/lang/String
```

In bytecode, `List.get` returns `Object`; the cast to `String` is inserted by the compiler.

Why erasure rather than keeping types at runtime like C#? Generics arrived in Java 5 (2004), when millions of lines already used non-generic collections. Erasure let new and old code, new and old libraries run together without recompiling, and without changing the JVM. The price is the restrictions in the next fold.

Picture it: type arguments are labels on crates. They're checked carefully at goods-in (compile time) and then peeled off the crates, but the warehouse ledger (declarations in the `.class` file) still records what each crate holds.
::::

::::deep[Consequences of erasure, `instanceof` since Java 16, and overloads with the same erasure]
| Can't do | Why | Use instead |
| --- | --- | --- |
| `List<int>` | Primitives aren't `Object`s | `List<Integer>`, `IntStream`, `int[]`, a primitive collections library |
| `new T()` | Nobody knows which class `T` is | `Supplier<T>` or `Class<T>` |
| `new T[n]`, `new List<String>[n]` | Arrays need the real element type | `Array.newInstance(type, n)`, `toArray(String[]::new)`, `List` |
| `obj instanceof List<String>` (with `obj` an `Object`) | `List<String>` and `List<Integer>` can't be told apart | `obj instanceof List<?>`, then check each element |
| `static T field` | Shared by every `Box<String>` and `Box<Integer>` | Move `T` down to a static generic method |
| `class MyEx<T> extends Exception`, `catch (T e)` | `catch` decides by the real type at runtime | A non-generic exception with data in fields |
| Overloads `f(List<String>)` and `f(List<Integer>)` | Same erasure `f(List)` | Different names |

Since Java 16 (JLS 16 §15.20.2 dropped the rule that the type after `instanceof` must be reifiable), `instanceof List<String> ls` is allowed **when the compiler can prove it's safe**, that is, when the static type is already `Collection<String>` or `List<String>`. On an `Object` it's still an error: `Object cannot be safely cast to List<String>`.

:::pitfall[Two overloads that differ only in type arguments don't compile]{level=mid}
```java
void save(List<String> names) { }
void save(List<Integer> ids) { }   // error: name clash ... have the same erasure
```
After erasure both are `save(List)`, and a class can't have two methods with the same signature. Overloading is based on the number and erased types of parameters, not on type arguments. Fix it with clear names (`saveNames`, `saveIds`), which usually read better anyway.
:::
::::

::::deep[Bridge methods: `javap -p` and a `ClassCastException` thrown from a line you didn't write]
Erasure can break overriding, so the compiler generates an extra bridging method.

```java
public final class Name implements Comparable<Name> {
    private final String value;
    public Name(String value) { this.value = value; }

    @Override
    public int compareTo(Name other) { return value.compareTo(other.value); }
}
```

After erasure, `Comparable` has `compareTo(Object)` while the class has `compareTo(Name)`: two different signatures. The compiler generates a synthetic **bridge method** `compareTo(Object)` that casts the argument to `Name` and calls `compareTo(Name)`.

```text
$ javap -p Name
public final class Name implements java.lang.Comparable<Name> {
  public int compareTo(Name);
  public int compareTo(java.lang.Object);     // bridge: checkcast Name, then call compareTo(Name)
}
```

Calling through a raw type with the wrong type:

```java
Comparable raw = new Name("a");
raw.compareTo("x");   // ClassCastException: String cannot be cast to Name (from the bridge method)
```

- Calling through a raw type with the wrong type: the `ClassCastException` comes from the bridge, a line you never wrote.
- Reflection-based frameworks (Spring, Hibernate, Jackson) filter with `Method.isBridge()` so they don't process a method twice.
::::

::::deep[Heap pollution and `@SafeVarargs`]
Heap pollution is a variable of type `List<String>` pointing at an object that isn't really that type; the error only shows up later, at a compiler-inserted cast. The compiler warns `unchecked` whenever this can happen. Common sources: raw types and **generic varargs**, because varargs is an array and you can't create a real `T[]`:

```java
static <T> T[] toArray(T... args) { return args; }      // warning: possible heap pollution

static <T> T[] pickTwo(T a, T b, T c) {
    return toArray(a, b);   // T erases to Object -> always creates an Object[]
}

String[] two = pickTwo("a", "b", "c");
// ClassCastException: [Ljava.lang.Object; cannot be cast to [Ljava.lang.String;
```

Inside `pickTwo` the varargs array is an `Object[]`; when it reaches the caller and is cast to `String[]`, it blows up.

| `@SafeVarargs` | |
| --- | --- |
| The promise | The method **doesn't write** to the varargs array and **doesn't leak** it; the caller's warning goes away |
| Allowed on | Methods that can't be overridden: `static`, `final`, `private` (since Java 9), constructors |
| JDK examples | `List.of(E...)`, `Set.of(E...)`, `Arrays.asList(T...)`, `Stream.of(T...)` |

```java
@SafeVarargs
static <T> List<T> listOf(T... items) {
    return List.of(items);    // only reads the array; List.of copies into its own structure
}
```

:::pitfall[Returning a generic varargs array causes a `ClassCastException` at the caller]{level=senior}
`static <T> T[] toArray(T... a) { return a; }` looks harmless. But call it from another generic method (`<T> T[] pickTwo(T a, T b, T c) { return toArray(a, b); }`) and the array created is an `Object[]`, so `String[] r = pickTwo("a", "b", "c")` throws `ClassCastException` at the caller.

Rule: never return a generic varargs array, never write to it. Only when you keep both promises should you add `@SafeVarargs`; adding it wrongly just hides the warning, it doesn't make the code safe.
:::
::::

::::deep[Erasure doesn't remove declarations: the `Signature` attribute and reflection]
An object doesn't know its type arguments, but **declarations** keep them in the `.class` file's `Signature` attribute.

```java
class Holder {
    Map<String, List<Integer>> data;
}

Field f = Holder.class.getDeclaredField("data");
System.out.println(f.getGenericType());
// java.util.Map<java.lang.String, java.util.List<java.lang.Integer>>
```

Declared types of fields, parameters, return types and supertypes (`class UserRepo extends BaseRepo<User>`) are read with `Field.getGenericType()`, `Method.getGenericReturnType()`, `Class.getGenericSuperclass()`. Spring (`ResolvableType`), Jackson and Hibernate rely on this to know that a `List<Address>` field should deserialize into `Address`, and Spring uses it to know what to inject into a `Repository<User>`. It's also the basis of type tokens. "Generics are completely erased at runtime" is wrong, even though introductory material often says it.
::::

::::deep[Raw types and reifiable types]
Raw types (`List`, `Map`, `Comparable` without type arguments) exist only for compatibility with pre-Java 5 code; using one switches off generic checking for that variable. A raw type can even corrupt a collection that's referenced elsewhere with the right type:

```java
List<String> strings = new ArrayList<>();
List raw = strings;          // allowed, no warning
raw.add(42);                 // unchecked warning, but it runs
System.out.println(strings.size());   // 1

String s = strings.get(0);   // ClassCastException here, far from the cause
```

| Legitimate raw types | When you must work with non-type-safe code |
| --- | --- |
| The class literal `List.class` (there's no `List<String>.class`) | Turn on `-Xlint:unchecked` |
| `instanceof` (though `instanceof List<?>` says it better) | `@SuppressWarnings("unchecked")` on the smallest scope, with a comment on why it's safe |
| Old libraries without generics | Wrap with `Collections.checkedList(list, String.class)` so `add` is checked immediately |

Why it fails where you read: `raw.add(42)` only produces an unchecked warning, not an error. The `Integer` sits quietly in the list until someone calls `String s = strings.get(0)`. Only then does the compiler-inserted cast throw `ClassCastException`, possibly in another module, hours later. To find the culprit, temporarily wrap the list with `Collections.checkedList`: the error is thrown right at the bad `add`.

A **reifiable** type keeps full type information at runtime; arrays, `instanceof` and checked casts only work with these.

| Reifiable | Not reifiable |
| --- | --- |
| Primitives (`int`), non-generic types (`String`, `Number`) | `List<String>`, `T` |
| Raw types (`List`) | `List<? extends Number>` |
| Only unbounded wildcards (`List<?>`, `Map<?, ?>`) | `Map<String, T>` |
| Arrays of reifiable elements (`String[]`, `List<?>[]`) | |

- Arrays need their `ArrayStoreException` check, so `new List<?>[10]` is allowed and `new List<String>[10]` isn't.
- A cast to a non-reifiable type (`(List<String>) obj`) is an unchecked cast.
- Varargs of a non-reifiable type trigger heap pollution warnings.
::::

::::deep[Type tokens: `Class<T>`, `Supplier<T>`, super type tokens, and a hand-written `TypeRef<T>`]
When a method needs the type at runtime (to create objects or arrays, or deserialize JSON), pass the type in as a value.

**Class token**: pass a `Class<T>`, which gives you `type.cast(obj)` (a checked cast) and `type.isInstance(obj)`. The JDK uses this pattern in `EnumMap(Class<K>)`, `Collections.checkedList(list, Class<E>)`, `ServiceLoader.load(Class<S>)`.

```java
static <T> T[] newArray(Class<T> type, int size) {
    @SuppressWarnings("unchecked")   // safe: Array.newInstance creates a real T[]
    T[] array = (T[]) Array.newInstance(type, size);
    return array;
}

String[] names = newArray(String.class, 3);
```

**Factory**: replace `new T()` with a `Supplier<T>`, shorter than reflection and it can pass constructor arguments.

```java
static <T> T create(Supplier<? extends T> factory) { return factory.get(); }

StringBuilder sb = create(StringBuilder::new);
String[] arr = List.of("a", "b").toArray(String[]::new);   // IntFunction<T[]> is a factory too
```

**Super type token**: `Class<T>` can't represent `List<User>`. Neal Gafter's trick: create an **anonymous subclass** of an abstract generic class; the supertype is recorded in the `.class` file, so it can be read back.

```java
// Jackson
List<User> users = objectMapper.readValue(json, new TypeReference<List<User>>() {});

// Spring RestClient / RestTemplate / WebClient
List<User> users = restClient.get().uri("/users")
        .retrieve()
        .body(new ParameterizedTypeReference<List<User>>() {});

// Gson
Type listType = new TypeToken<List<User>>() {}.getType();
```

The `{}` is required: it creates the anonymous subclass. Without it, the code doesn't compile (the class is abstract), so you can't misuse it silently.

A super type token in ten lines:

```java
public abstract class TypeRef<T> {
    private final Type type;

    protected TypeRef() {
        ParameterizedType superType = (ParameterizedType) getClass().getGenericSuperclass();
        this.type = superType.getActualTypeArguments()[0];
    }

    public Type type() { return type; }
}

Type t = new TypeRef<Map<String, List<Integer>>>() {}.type();
// java.util.Map<java.lang.String, java.util.List<java.lang.Integer>>
```

The constructor reads the generic supertype of the anonymous class itself (`getGenericSuperclass()`) and takes its first type argument.

:::pitfall[`objectMapper.readValue(json, List.class)` returns a list of `LinkedHashMap`, not `User`]{level=mid}
`List.class` carries no type argument, so Jackson deserializes each object into a `LinkedHashMap`; `ClassCastException: LinkedHashMap cannot be cast to User` only fires when you take an element out. Fix: `new TypeReference<List<User>>() {}`, `objectMapper.getTypeFactory().constructCollectionType(List.class, User.class)`, or read into a `User[]`. For `restTemplate.getForObject(url, List.class)` → use `ParameterizedTypeReference`.
:::

Quick pick: `Class<T>` for type-keyed lookups, `Supplier<T>` to create objects, super type tokens for JSON and HTTP clients.

| Approach | Strength | Weakness | Fits |
| --- | --- | --- | --- |
| `Class<T>` | `cast`/`isInstance`, arrays via `Array.newInstance` | Can't represent `List<User>` | Type-keyed lookups, `EnumMap` |
| `Supplier<T>` / `IntFunction<T[]>` | No reflection, compile-time safe | Only creates objects; can't ask "what is T" | Creating objects |
| Super type token (`TypeReference`, `ParameterizedTypeReference`) | Keeps full nested types | Needs an anonymous class, yields a `java.lang.reflect.Type`, no safe cast like `Class<T>.cast` | Serialization, HTTP clients |
::::

::::deep[Generics with records and sealed interfaces: `Result<T>`, `Pair<A, B>` and Spring]
A sealed interface plus generic records gives you a sum type like `Result<T>`, and the compiler checks that a `switch` covers every case. Records arrived in Java 16 (JEP 395), sealed interfaces in Java 17 (JEP 409), record patterns in `switch` in Java 21 (JEP 440, JEP 441); the first two are both in the Java 17 LTS.

```java
public sealed interface Result<T> permits Ok, Err {}
public record Ok<T>(T value) implements Result<T> {}
public record Err<T>(String message) implements Result<T> {}

static String describe(Result<Integer> result) {
    return switch (result) {
        case Ok<Integer>(Integer v) when v > 100 -> "big " + v;
        case Ok(var v) -> "ok " + v;              // Java 21 infers Ok<Integer>
        case Err(var message) -> "error: " + message;
    };
}
```

- The `switch` is **exhaustive**: sealed `Result` has exactly two subtypes, so no `default` is needed; add a subtype to `permits` and every `switch` missing a case fails to compile.
- Record patterns **infer type arguments**: `case Ok(var v)` is `Ok<Integer>`, and `v` is an `Integer`.

Common uses: validation results, calls to external services, event sourcing (`sealed interface OrderEvent`), `ApiResponse<T>`. Pick exceptions for abnormal failures that should stop the request; `Result<T>` when failure is normal. See also [Exceptions in Java](/en/posts/exception-trong-java).

| Business error | Exception | Sealed `Result<T>` |
| --- | --- | --- |
| Propagation | Bubbles up on its own, handled in `@RestControllerAdvice` | Passed by hand through each layer (`map`/`flatMap`) |
| Method signature | Doesn't say how it fails (unchecked) | The failure is in the return type; `switch` forces handling every case |
| Rollback | Integrates with `@Transactional` | Doesn't trigger it |
| Cost | Builds a stack trace if used often | Cheap |
| For | Abnormal failures that must stop the request | "Failure is normal": bulk validation, partner calls, parsing line by line |

`Err<T>` doesn't use `T` in any field, but it still needs `T` to be a `Result<T>`. If you want typed errors too, use `Result<T, E>`.

**Generic record**: a pair of values without writing `equals/hashCode/toString`:

```java
public record Pair<A, B>(A first, B second) {
    public static <A, B> Pair<A, B> of(A first, B second) { return new Pair<>(first, second); }

    public <C> Pair<A, C> withSecond(C newSecond) { return new Pair<>(first, newSecond); }
}

Pair<String, Integer> p = Pair.of("age", 30);
Pair<String, Boolean> q = p.withSecond(true);
```

In Spring you use generics every day without noticing: `JpaRepository<User, Long>` (see [ORM and JPA](/en/posts/orm-va-jpa)), `ResponseEntity<UserDto>`, `Optional<T>`, `Page<T>`. Spring even **injects by generic type**: with `Validator<User>` and `Validator<Order>` as two beans, `@Autowired Validator<User> v` gets the first one, thanks to the declaration metadata in the `.class` file (see [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection)).
::::

## 5. Working with AI

**Key idea:** AI writes generic signatures that look right and compile; what you check yourself is where the types get bypassed (raw types, unchecked casts, a type token containing `T`) and whether a signature is too rigid.

**Hand to the AI:** migrating raw-type code to generics, writing PECS signatures, generating tests that call the API with `List<Integer>`, `List<Number>` and mixed lists.

**Check yourself in AI-written code:**

- [ ] The build with `-Xlint:unchecked` has no new warnings; `@SuppressWarnings("unchecked")` is on the smallest scope, with a comment on why it's safe.
- [ ] No raw types except class literals (`List.class`).
- [ ] Read-only parameters are `? extends`, write-only ones `? super`; return types have no wildcards.
- [ ] Type tokens are always concrete: no `readValue(json, List.class)`, no `TypeReference<List<T>>`.
- [ ] `@SafeVarargs` only on methods that neither write to nor return the varargs array.
- [ ] No `<T>` on a class that only one method uses.

**Sample prompt:**

```text
Below are the generic utility methods in the billing module.
1. For each parameter, say whether the method reads, writes or both; propose a PECS signature.
2. List every raw type, unchecked cast and @SuppressWarnings; for each, explain why it's safe or how to remove it.
3. Point out where the type is needed at runtime (JSON, arrays, new T) and which type token is used.
4. Write JUnit tests calling each method with List<Integer> where the parameter is numeric, and with a mixed list.
Don't change the code until I've approved the list above.
```

## 6. Exercises for the AI era

**Key idea:** review an AI-written helper, choose a signature, read a heap pollution incident.

### Exercise 1: Review the `readList` helper an AI wrote

The AI wrote a shared helper and described it as "type-safe, uses TypeReference so no type is lost". Find the bug, name a test that proves it, then fix it.

```java
static <T> List<T> readList(String json) throws IOException {
    return MAPPER.readValue(json, new TypeReference<List<T>>() {});
}

List<Order> orders = readList(body);
Order first = orders.get(0);
```

::::deep[Solution to Exercise 1: a `T` inside the type token]
The bug: the anonymous subclass records exactly the declaration `List<T>` in the `.class` file, where `T` is a **type variable**, not `Order`. Every call uses the same anonymous class, so there's no way to know this call's `T`. Jackson doesn't know what `T` is, treats it as `Object`, and returns a list of `LinkedHashMap`. Check it with the hand-written `TypeRef` from section 4:

```java
static <T> Type tokenFor() { return new TypeRef<List<T>>() {}.type(); }
System.out.println(Main.<String>tokenFor());   // java.util.List<T>, not List<String>
```

The test: `assertInstanceOf(Order.class, readList(json).get(0))` goes red with a `LinkedHashMap`. A test that only checks `size()` stays green, which is how the bug slipped through.

Fix: make the caller pass a concrete type.

```java
static <T> List<T> readList(String json, Class<T> type) throws IOException {
    JavaType listType = MAPPER.getTypeFactory().constructCollectionType(List.class, type);
    return MAPPER.readValue(json, listType);
}
// or take a TypeReference<List<T>> built by the caller: readList(json, new TypeReference<List<Order>>() {})
```
::::

### Exercise 2: Choose between two `calculateTotalPrice` signatures

`InventoryItem<T>` has an ID that is a number (`1001`) or a string SKU (`"SKU12345"`). You need the total price of a list holding both kinds: 1500 and 1200 give `Total price: 2700.0`. The AI offers two options:

```java
// A
static <T> BigDecimal calculateTotalPrice(List<InventoryItem<T>> items)
// B
static BigDecimal calculateTotalPrice(Collection<? extends InventoryItem<?>> items)
```

Pick one, explain why, then say when `T` would be the right choice.

:::pitfall[`List<Box<T>>` won't accept a mixed list of `Box<Integer>` and `Box<String>`]{level=mid}
The signature `static <T> double total(List<InventoryItem<T>> items)` forces every element to share the **same** `T`. A `List<InventoryItem<?>>` holding both numeric-ID and SKU items can't be passed in (`method cannot be applied to given types`).

If the method doesn't need to know `T`, use `Collection<? extends InventoryItem<?>>`: it accepts both the mixed list and a uniform `List<InventoryItem<Integer>>`.
:::

::::deep[Solution to Exercise 2: pick B; full code, output and explanation]
Pick **B**: the total only reads (producer) and doesn't care about the ID type. **A** (the original task often gets written as `static <T> double calculateTotalPrice(List<InventoryItem<T>> items)`) forces every element to share one `T`, so it rejects a list holding both `InventoryItem<Integer>` and `InventoryItem<String>`. The full task: an `InventoryItem<T>` class with an ID, a name and a price; `InventoryUtils.printItemInfo` prints `ID: ..., Name: ..., Price: ...`; `calculateTotalPrice` sums the prices. `T` belongs where it **links** two positions, as in `findById` below. Runnable with `java Main.java`:

```java
import java.math.BigDecimal;
import java.util.*;

public class Main {
    public static void main(String[] args) {
        List<InventoryItem<?>> items = List.of(
                new InventoryItem<>(1001, "Laptop Dell", new BigDecimal("1500.0")),
                new InventoryItem<>("SKU12345", "iPhone 15", new BigDecimal("1200.0")));

        items.forEach(InventoryUtils::printItemInfo);    // capture: each element gets its own T
        System.out.println("Total price: " + InventoryUtils.calculateTotalPrice(items));

        List<InventoryItem<Integer>> laptops = List.of(
                new InventoryItem<>(1, "ThinkPad", new BigDecimal("1100.50")),
                new InventoryItem<>(2, "MacBook", new BigDecimal("1999.99")));
        System.out.println("Laptops total: " + InventoryUtils.calculateTotalPrice(laptops));
        System.out.println("Find 2: " + InventoryUtils.findById(laptops, 2).map(InventoryItem::getName).orElse("none"));
        // InventoryUtils.findById(laptops, "2");   // compile error: T can't be both Integer and String
    }
}

final class InventoryItem<T> {
    private final T id;                 // the ID is the identity: it can't change after creation
    private String name;
    private BigDecimal price;

    InventoryItem(T id, String name, BigDecimal price) {
        this.id = Objects.requireNonNull(id, "id");
        setName(name);
        setPrice(price);
    }

    T getId() { return id; }
    String getName() { return name; }
    BigDecimal getPrice() { return price; }

    void setName(String name) { this.name = Objects.requireNonNull(name, "name"); }

    void setPrice(BigDecimal price) {
        if (price.signum() < 0) throw new IllegalArgumentException("price must be >= 0");
        this.price = price;
    }
}

final class InventoryUtils {
    private InventoryUtils() {}

    // The signature the task asks for: a generic method, T inferred from the argument
    static <T> void printItemInfo(InventoryItem<T> item) {
        System.out.printf("ID: %s, Name: %s, Price: %s%n", item.getId(), item.getName(), item.getPrice());
    }

    // a producer that doesn't care about the ID type -> ? extends InventoryItem<?>
    static BigDecimal calculateTotalPrice(Collection<? extends InventoryItem<?>> items) {
        BigDecimal total = BigDecimal.ZERO;
        for (InventoryItem<?> item : items) total = total.add(item.getPrice());
        return total;
    }

    // here T really links two parameters: the ID you search for must match the items' ID type
    static <T> Optional<InventoryItem<T>> findById(Collection<InventoryItem<T>> items, T id) {
        for (InventoryItem<T> item : items) {
            if (item.getId().equals(id)) return Optional.of(item);
        }
        return Optional.empty();
    }
}
```

Output on JDK 21:

```text
ID: 1001, Name: Laptop Dell, Price: 1500.0
ID: SKU12345, Name: iPhone 15, Price: 1200.0
Total price: 2700.0
Laptops total: 3100.49
Find 2: MacBook
```

- `calculateTotalPrice` accepts both a `List<InventoryItem<?>>` (mixed) and a `List<InventoryItem<Integer>>` (uniform): `? extends InventoryItem<?>` is a producer (read-only) that doesn't care about the ID type.
- `printItemInfo` keeps a generic signature. The call `items.forEach(InventoryUtils::printItemInfo)` still compiles even though the elements are `InventoryItem<?>`, because the compiler "captures" the unknown type as a `T` for each call. Since `T` appears only once in the signature, `printItemInfo(InventoryItem<?> item)` is equivalent and shorter.
- `findById` is where `T` really earns its place: it forces the ID you search for to match the items' ID type, so `findById(laptops, "2")` is rejected at compile time.
- Prices are `BigDecimal` rather than `double`, so the total doesn't pick up rounding errors; `new BigDecimal("1500.0")` still prints `1500.0`.

A senior would go further:

- Drop the setters for `price` and `name`: the item becomes immutable, and a price change creates a new item or a price-history entry.
- Use `record InventoryItem<T>(T id, String name, BigDecimal price)` with a compact constructor for validation.
- Question the two ID types altogether: in a real system a dedicated `Sku` type (a record wrapping a `String`) says more than a generic `T`.
::::

### Exercise 3: Read a revenue report incident

The nightly report failed 3 times this week, each time after the legacy CSV import job ran. The log:

```text
java.lang.ClassCastException: class java.lang.String cannot be cast to class billing.Invoice
    at billing.ReportService.sumTotals(ReportService.java:41)
    at billing.NightlyReport.run(NightlyReport.java:18)
```

Line 41 is `for (Invoice inv : invoices)`, in a file nobody has touched in 6 months. Last week `LegacyCsvImporter.importInto(List rows)` was merged. Diagnose it, say what you do in the first 15 minutes, and how you fix the root cause.

::::deep[Solution to Exercise 3: heap pollution from a raw type]
Diagnosis: **heap pollution**. `importInto(List rows)` takes the `List<Invoice>` through a raw type and `add`s strings to it; the compiler only gives an unchecked warning. The compiler-inserted cast in `ReportService`'s `for` loop is what notices, so the stack trace points at the wrong place.

First 15 minutes: temporarily wrap the list with `Collections.checkedList(invoices, Invoice.class)` before passing it to the importer. The error is then thrown right at the bad `add`, with a message like `Attempt to insert class java.lang.String element into collection with element type class billing.Invoice`, and the stack trace points at the importer. Disable the import job if you need to rerun the report.

Root fix: change the signature to `importInto(Collection<? super Invoice> rows)` and parse each CSV line into an `Invoice` (or a `Result<Invoice>` for bad lines). Add `-Xlint:unchecked -Werror` to the build so unchecked warnings become errors.
::::

::::deep[More practice: fix four signatures that are too rigid]
These signatures compile but are too rigid. Fix them so they accept every reasonable argument.

```java
// Before
static double average(List<Number> nums)
static <T> void addAll(List<T> target, List<T> source)
static <T> T maxBy(List<T> items, Comparator<T> cmp)
static <T> void forEachMatching(List<T> src, Predicate<T> p, Consumer<T> action)
```

Solution:

```java
static double average(Collection<? extends Number> nums) {
    if (nums.isEmpty()) throw new IllegalArgumentException("empty");
    double sum = 0;
    for (Number n : nums) sum += n.doubleValue();
    return sum / nums.size();
}

static <T> void addAll(Collection<? super T> target, Collection<? extends T> source) {
    for (T t : source) target.add(t);
}

static <T> T maxBy(Collection<? extends T> items, Comparator<? super T> cmp) {
    Iterator<? extends T> it = items.iterator();
    if (!it.hasNext()) throw new NoSuchElementException();
    T best = it.next();
    while (it.hasNext()) {
        T x = it.next();
        if (cmp.compare(x, best) > 0) best = x;
    }
    return best;
}

static <T> void forEachMatching(Iterable<? extends T> src,
                                Predicate<? super T> p,
                                Consumer<? super T> action) {
    for (T t : src) if (p.test(t)) action.accept(t);
}

average(List.of(1, 2, 3, 4));                         // List<Integer>
average(Set.of(1.5, 2.5));                            // Set<Double>
Comparator<Object> byString = Comparator.comparing(Object::toString);
Integer m = maxBy(List.of(3, 12, 9), byString);       // 9 (compared as strings)
forEachMatching(List.of(1, 2, 3, 4),
        (Number n) -> n.intValue() % 2 == 0,
        (Object o) -> System.out.println("even " + o));
```

Besides the wildcards, the new signatures also widen `List` to `Collection`/`Iterable`: ask only for the capabilities the method actually uses.
::::

::::deep[More practice: `LruCache<K, V>` with PECS signatures]
Task: write an `LruCache<K, V>` with a size limit that evicts the least recently used entry when full, with a `getOrCompute(key, loader)` method. The main point is practising PECS signatures for `loader` and `putAll`.

```java
final class LruCache<K, V> {
    private final int capacity;
    private final LinkedHashMap<K, V> map;

    LruCache(int capacity) {
        if (capacity <= 0) throw new IllegalArgumentException("capacity must be > 0");
        this.capacity = capacity;
        // accessOrder = true: every get/put moves the entry to the end
        this.map = new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
                return size() > LruCache.this.capacity;
            }
        };
    }

    Optional<V> get(K key) { return Optional.ofNullable(map.get(key)); }
    void put(K key, V value) { map.put(key, value); }

    V getOrCompute(K key, Function<? super K, ? extends V> loader) {
        return map.computeIfAbsent(key, loader);
    }

    void putAll(Map<? extends K, ? extends V> other) { map.putAll(other); }
}

LruCache<String, Integer> cache = new LruCache<>(2);
cache.getOrCompute("a", String::length);
cache.getOrCompute("bb", String::length);
cache.get("a");                            // "a" was just used
cache.getOrCompute("ccc", String::length); // full -> evicts "bb"
Function<Object, Integer> hash = Object::hashCode;
cache.getOrCompute("d", hash);             // a Function<Object, Integer> works thanks to ? super K
```

Note: this cache is **not thread-safe**. In production use Caffeine (or `Collections.synchronizedMap` for light load); don't hand-roll a concurrent cache.
::::

::::deep[More practice: `Result<T>` with `map`, `flatMap`, `orElse`]
Task: extend the sealed `Result<T>` with `map`, `flatMap` and `orElse`, then use it to parse a string into a positive number and double it, without using exceptions to report errors.

```java
sealed interface Result<T> permits Result.Ok, Result.Err {
    record Ok<T>(T value) implements Result<T> {}
    record Err<T>(String error) implements Result<T> {}

    static <T> Result<T> ok(T value) { return new Ok<>(value); }
    static <T> Result<T> err(String error) { return new Err<>(error); }

    default <R> Result<R> map(Function<? super T, ? extends R> f) {
        return switch (this) {
            case Ok<T>(T v) -> new Ok<>(f.apply(v));
            case Err<T>(String e) -> new Err<>(e);
        };
    }

    default <R> Result<R> flatMap(Function<? super T, ? extends Result<? extends R>> f) {
        return switch (this) {
            case Ok<T>(T v) -> narrow(f.apply(v));
            case Err<T>(String e) -> new Err<>(e);
        };
    }

    default T orElse(T fallback) {
        return this instanceof Ok<T>(T v) ? v : fallback;
    }

    // Safe because Result is immutable: T only ever comes out, it's never written in
    @SuppressWarnings("unchecked")
    private static <R> Result<R> narrow(Result<? extends R> r) { return (Result<R>) r; }
}

static Result<Integer> parse(String s) {
    try { return Result.ok(Integer.parseInt(s)); }
    catch (NumberFormatException e) { return Result.err("not a number: " + s); }
}
static Result<Integer> positive(int n) {
    return n > 0 ? Result.ok(n) : Result.err("not positive: " + n);
}

parse("42").flatMap(Main::positive).map(n -> n * 2);    // Ok[value=84]
parse("-3").flatMap(Main::positive).map(n -> n * 2);    // Err[error=not positive: -3]
parse("abc").flatMap(Main::positive).map(n -> n * 2);   // Err[error=not a number: abc]
Result<Number> widened = parse("5").flatMap(Main::positive);   // thanks to ? extends R
```

- `Function<? super T, ? extends R>` is PECS (the function takes a `T` and gives back an `R`).
- `flatMap` takes a function returning `Result<? extends R>`, so a function returning `Result<Integer>` works where a `Result<Number>` is needed.
- The cast in `narrow` is unchecked but safe, because `Result` is immutable and only "produces" `T`. That's exactly the reasoning languages with declaration-site variance (Kotlin's `out T`) let the compiler do for you.
::::

::::deep[More practice: a type-safe heterogeneous container with `Key<T>`]
Task: write a `Context` that stores values of different types (a retry count as `Integer`, a user as `String`...) so that reading needs no cast and can't return the wrong type. The idea (from *Effective Java*, the "typesafe heterogeneous container"): put the type parameter on the **key** instead of the container.

```java
final class Key<T> {
    final String name;
    final Class<T> type;

    private Key(String name, Class<T> type) { this.name = name; this.type = type; }

    static <T> Key<T> of(String name, Class<T> type) { return new Key<>(name, type); }
}

final class Context {
    private final Map<Key<?>, Object> values = new HashMap<>();

    <T> void put(Key<T> key, T value) {
        values.put(key, key.type.cast(value));   // checked cast, stops raw types from cheating
    }

    <T> Optional<T> get(Key<T> key) {
        return Optional.ofNullable(key.type.cast(values.get(key)));
    }
}

Key<Integer> RETRIES = Key.of("retries", Integer.class);
Key<String> USER = Key.of("user", String.class);

Context ctx = new Context();
ctx.put(RETRIES, 3);
ctx.put(USER, "vinh");
int retries = ctx.get(RETRIES).orElse(0);   // no cast
// ctx.put(RETRIES, "three");               // compile error
```

The internal `Map<Key<?>, Object>` isn't type-safe, but the public API guarantees each value always matches its key's type, and `Class.cast` checks again at runtime. Spring uses a similar idea in `AttributeAccessor`, Netty in `AttributeKey<T>`, Reactor in `Context`.
::::

::::deep[More practice: a bounded generic transaction record]
Task: write a generic class with three type parameters for the transaction ID, the amount and the status. The ID is a number or a string, the amount an integer or a decimal, the status a string or an enum; create a few objects and print them.

Use a record to keep it short, add the bound `AMOUNT extends Number` so nobody passes a `String` as the amount, and check for null in the compact constructor.

```java
enum TxStatus { PENDING, SUCCESS, FAILED }

record Transaction<ID, AMOUNT extends Number, STATUS>(ID id, AMOUNT amount, STATUS status) {
    Transaction {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(amount, "amount");
        Objects.requireNonNull(status, "status");
    }
}

var t1 = new Transaction<>(1001L, new BigDecimal("250000.50"), TxStatus.SUCCESS);
var t2 = new Transaction<>("TX-ABC", 99, "FAILED");
System.out.println(t1);   // Transaction[id=1001, amount=250000.50, status=SUCCESS]
```

Review notes: three type parameters is too many for a real business model. Money should always be `BigDecimal` (never `double`), and status should always be an enum. Generics fit **data structures and infrastructure** (containers, repositories, caches); business models want concrete types. The `AMOUNT extends Number` bound at least blocks the most obvious mistake.
::::

## Remember

- [ ] Explain why `List<Integer>` isn't a `List<Number>`, while `Integer[]` is a `Number[]`.
- [ ] Choose `? extends`, `? super` or `T` for each parameter with PECS; never return a wildcard type.
- [ ] Name the compiler's four jobs (check, erase, insert casts, generate bridges) and what erasure forbids.
- [ ] Know that a `ClassCastException` can fire on a line you didn't write, and use `Collections.checkedList` to find the bad write.
- [ ] Pick `Class<T>`, `Supplier<T>` or `TypeReference` (mind the `{}`) when you need the type at runtime.
- [ ] Review AI-written code: no raw types, no `TypeReference<List<T>>`, every unchecked cast justified.

::::deep[References]
Checked November 2026.

- [JLS 16, §15.20.2: the `instanceof` operator](https://docs.oracle.com/javase/specs/jls/se16/html/jls-15.html#jls-15.20.2) (reifiable requirement dropped in Java SE 16)
- [JLS 9, §9.6.4.7: `@SafeVarargs`](https://docs.oracle.com/javase/specs/jls/se9/html/jls-9.html#jls-9.6.4.7) (allowed on `private` methods)
- [JEP 395: Records](https://openjdk.org/jeps/395) (Java 16) · [JEP 409: Sealed Classes](https://openjdk.org/jeps/409) (Java 17) · [JEP 440: Record Patterns](https://openjdk.org/jeps/440) and [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441) (Java 21)
- [C#: Generics in the runtime](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/generics/generics-in-the-run-time) · [Go 1.18 release notes](https://go.dev/doc/go1.18)
- Joshua Bloch, *Effective Java* (PECS, typesafe heterogeneous container)
::::

## Useful phrases for interviews

- "Generics move type errors from runtime to compile time; the casts are still there, but the compiler generates them and proves they're safe."
- "Java generics are invariant, so a list of integers isn't a list of numbers. If it were, you could sneak a double into it."
- "I **put the type parameter on the method** because it only matters for that one call."
- "A bound like `T extends Comparable<? super T>` **lets me call compareTo** on T."
- "Arrays are covariant and **check writes at runtime**; generics are invariant and check at compile time."
- "With `var`, I **write the type argument on the right**, or the diamond infers Object."
- "The compiler **infers T from the arguments**, so explicit type witnesses are rare."
- "A generic class is the right tool for **containers and infrastructure**; business models usually want concrete types."
- "I follow PECS: if the parameter produces values I read, it's `? extends T`; if it consumes values I write, it's `? super T`."
- "A `? extends` parameter is **read-only in practice**: I can take elements out, but I can't put anything in except null."
- "The comparator **consumes** elements, so it's `Comparator<? super T>`."
- "If the type parameter **appears only once** in the signature, I replace it with a wildcard."
- "I keep the public signature as `List<?>` and **capture the wildcard** in a private helper."
- "I **never return a wildcard type**; it would force every caller to deal with it."
- "With `<T> total(List<Item<T>>)`, **every element has to share the same T**, so a mixed list won't compile."
- "PECS is easy to see in the JDK: `Collections.copy` takes a **super** destination and an **extends** source."
- "Because of type erasure, `ArrayList<String>` and `ArrayList<Integer>` share the same runtime class, which is why you can't do `new T()` or `instanceof List<String>`."
- "Erasure removes type arguments from objects, but declared signatures are kept in the class file, and that's what Jackson's `TypeReference` relies on."
- "When a method needs the type at runtime, I pass it in explicitly, as a `Class<T>`, a `Supplier<T>`, or a type reference for nested generics."
- "I treat unchecked warnings as potential bugs; if I suppress one, it's on the smallest scope possible with a comment explaining why it's safe."
- "A sealed interface with generic records gives me an exhaustive switch, so adding a new case breaks the build exactly where it needs to be handled."
- "Erasure was **the price of backward compatibility**: old and new code run together on the same JVM."
- "The cast is still in the bytecode; the compiler **inserts it and proves it safe**."
- "That's a bridge method: **a synthetic method the compiler generates** to keep overriding working after erasure."
