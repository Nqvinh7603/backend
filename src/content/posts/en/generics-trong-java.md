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
  C["Compile: full type checks"] --> E["Erasure: drop type arguments"]
  E --> R["Runtime: List#lt;String#gt; = List#lt;Integer#gt;"]
  R --> T["Need the type at runtime: pass a type token"]
  C --> P["PECS: read extends, write super"]
```

- Generics move type errors to compile time; with no unchecked warnings, the casts the compiler inserts never fail.
- Generics are **invariant**: `List<Integer>` is not a `List<Number>`; arrays are covariant and throw `ArrayStoreException` at runtime.
- **PECS**: a read-only parameter takes `? extends T`, a write-only one `? super T`, read and write takes `T`.
- After checking, Java erases type arguments from objects (**type erasure**); declarations in the `.class` file remain.
- Raw types and `List.class` make `ClassCastException` blow up where data is read, far from the bug; need the type at runtime, pass a type token.

**Read on if:** you write APIs that take collections, deserialize JSON into `List<T>`, or are about to review AI-generated generic signatures.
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

## 1. The problem

A reconciliation job reads **12,000 orders** with `objectMapper.readValue(json, List.class)` and assigns them to a `List<Order>`. It compiles with one unchecked warning, and a test with an empty list passes. In production, `orders.get(0).total()` throws `ClassCastException: LinkedHashMap cannot be cast to Order`, three calls away from the parsing.

## 2. Key idea

The compiler checks types, then **erases** the type arguments from objects and inserts casts where values are read. Anything that slipped past compile time (raw types, unchecked casts, `List.class`) is checked by nobody at runtime. The error fires at `get()`, not at `add()`.

When writing a signature, ask two questions. Does this parameter **provide** or **receive** data? Does the code need the type **at runtime**; if so, the type must be passed in as a value.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| `T` on a method | it links several places: input to output, two parameters of the same type | `T` appears only once; a wildcard is simpler |
| `? extends T` | the parameter is only read from (producer) | you need `add`; return types |
| `? super T` | the parameter only receives (consumer), comparators, callbacks | you need to read exactly `T` back |
| `List<?>` | element type doesn't matter: `size`, `clear`, printing | you need to write |
| Type token (`Class<T>`, `TypeReference`) | creating objects or arrays, deserializing JSON | compile-time checks are enough |
| Raw type | the class literal `List.class`, old libraries | any new code |

### 2.1 What does erasure forbid?

- `List<int>`: primitives aren't `Object`s; use `List<Integer>` or `IntStream`.
- `new T()`, `new T[n]`: nobody knows which class `T` is; pass a `Supplier<T>` or `Class<T>`.
- `obj instanceof List<String>`: can't be told apart; use `List<?>`.
- Overloads `f(List<String>)` and `f(List<Integer>)`: same signature after erasure, a compile error.

Arrays go the other way: `Integer[]` is a `Number[]`, so `nums[0] = 3.14` compiles and throws `ArrayStoreException` at runtime. Generics chose invariance to stop this at compile time.

## 3. In Java

Four lines to remember: invariance, PECS, erasure, type tokens.

```java
List<Integer> ints = List.of(1, 2, 3);
// List<Number> nums = ints;            // compile error: generics are invariant

// PECS: src provides (extends), dest receives (super)
static <T> void copyInto(Collection<? super T> dest, Collection<? extends T> src) {
    for (T item : src) dest.add(item);
}
List<Number> numbers = new ArrayList<>();
copyInto(numbers, ints);                // T = Integer -> [1, 2, 3]

// Erasure: at runtime both lists share one class
new ArrayList<String>().getClass() == new ArrayList<Integer>().getClass();   // true

// Need the type at runtime: pass it in as a value (mind the {})
List<Order> orders = objectMapper.readValue(json, new TypeReference<List<Order>>() {});
```

Other languages: C# keeps types at runtime (`typeof(T)`); Kotlin uses `inline fun <reified T>`; TypeScript erases every type and needs a runtime checker such as Zod.

::::deep[Heap pollution and `Collections.checkedList`]
**Heap pollution** is a `List<String>` variable pointing at an object that isn't really that type; the bug only shows later, in a compiler-inserted cast. Common sources: raw types and **generic varargs** (varargs are arrays, and a real `T[]` can't be created).

```java
List<String> strings = new ArrayList<>();
List raw = strings;          // allowed
raw.add(42);                 // only an unchecked warning, still runs
String s = strings.get(0);   // ClassCastException HERE, far from the bug
```

To find the bad write, wrap the list in `Collections.checkedList(list, String.class)`. The wrong `add` throws immediately, and the stack trace points at the culprit. Put `@SafeVarargs` only on methods that neither write into nor return the varargs array.
::::

## 4. Working with AI

AI writes generic signatures that look right and compile. What you check is where types are bypassed and whether a signature is too rigid.

**Hand to AI:** converting raw types to generics, writing PECS signatures, generating tests that call the API with `List<Integer>`, `List<Number>` and mixed lists.

**Check in AI-written code:**

- [ ] Building with `-Xlint:unchecked` adds no new warnings; `@SuppressWarnings("unchecked")` has the smallest scope and a stated reason.
- [ ] No raw types except class literals (`List.class`).
- [ ] Read-only parameters are `? extends`, write-only are `? super`; return types have no wildcards.
- [ ] Type tokens are concrete: no `readValue(json, List.class)`, no `TypeReference<List<T>>`.
- [ ] No class-level `<T>` used by only one method.

## 5. Exercises

### Exercise 1: Review a `readList` helper

The AI says: "type-safe, uses TypeReference so the type isn't lost". Find the bug, name a test that proves it, fix it.

```java
static <T> List<T> readList(String json) throws IOException {
    return MAPPER.readValue(json, new TypeReference<List<T>>() {});
}

List<Order> orders = readList(body);
Order first = orders.get(0);
```

::::deep[Solution to Exercise 1]
The anonymous subclass records exactly `List<T>` in its `.class`, where `T` is a **type variable**, not `Order`. Every call uses the same anonymous class, so Jackson doesn't know `T`, treats it as `Object`, and returns a list of `LinkedHashMap`.

Test: `assertInstanceOf(Order.class, readList(json).get(0))` fails. A test that only checks `size()` passes, which is how the bug slipped through.

Fix: take the type from the caller. `static <T> List<T> readList(String json, Class<T> type)` builds the type with `MAPPER.getTypeFactory().constructCollectionType(List.class, type)`, or let callers pass a concrete `TypeReference<List<Order>>`.
::::

### Exercise 2: Read a revenue report incident

The nightly report failed 3 times this week, each time after the legacy CSV import job ran. Log: `ClassCastException: class java.lang.String cannot be cast to class billing.Invoice at billing.ReportService.sumTotals(ReportService.java:41)`. Line 41 is `for (Invoice inv : invoices)`, and nobody touched that file in 6 months. Last week `LegacyCsvImporter.importInto(List rows)` was merged. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** heap pollution. `importInto(List rows)` receives the `List<Invoice>` as a raw type and `add`s strings to it; the compiler only warns. The compiler-inserted cast in `ReportService`'s `for` loop is the first to notice, so the stack trace points at the wrong place.
- **15 minutes:** wrap the list in `Collections.checkedList(invoices, Invoice.class)` before passing it to the importer: the bad `add` throws immediately, pointing at the importer. Pause the import job if the report must rerun.
- **Root fix:** the signature `importInto(Collection<? super Invoice> rows)`, parsing each CSV row into an `Invoice`. Add `-Xlint:unchecked -Werror` to the build.
::::

## Summary

- `List<Integer>` is not a `List<Number>`; covariant arrays fail at runtime instead.
- PECS: read `? extends`, write `? super`, both `T`.
- Erasure removes type arguments from objects; casts fail where data is read, far from the bug.
- Need the type at runtime: `Class<T>`, `Supplier<T>` or a `TypeReference` with a concrete type.
- No raw types, no unchecked warnings without a reason.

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
