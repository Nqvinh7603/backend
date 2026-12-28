---
title: "Java generics: type safety, wildcards, PECS and type erasure"
description: "A reconciliation job reads 12,000 orders from JSON. It compiles, the test is green, and production breaks on a line nobody touched. Following that bug shows when Java erases types, when you have to pass the type in yourself, and how to choose between extends and super."
date: 2026-11-17
area: java-core
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [generics, wildcard, pecs, type-erasure, invariance, type-token]
---

:::summary
Once the compiler has checked your types, it erases whatever is inside `<>`, so at runtime nobody knows a `List<Order>` from a `List<String>`. Code that needs the type at runtime, such as reading JSON, has to be given it. When you write a method that takes a collection, use `? extends T` for what you only read from and `? super T` for what you only write to.
:::

::::sheet
### Generics catch wrong types at compile time
Generics let the compiler report a wrong type at compile time. Without them, the error only shows up when the program runs.

```java
List names = new ArrayList();      // raw type
names.add(42);                     // no complaint
String s = (String) names.get(0); // ClassCastException

List<String> safe = new ArrayList<>();
// safe.add(42);                   // compile error
String first = safe.get(0);        // no cast needed
```

### Generic classes, generic methods and type parameters
Put the type parameter on the class when the type belongs to the object, and on the method when it only matters for one call. Static methods can't use the class's `T`.

- In `class Box<T>`, `T` is the type parameter. In `Box<String>`, `String` is the type argument.
- `Box<String>` is a parameterized type, and `Box` without `<>` is a raw type.
- `new Box<>(...)` lets the compiler infer the type from the left side.
- Write bounds as `<T extends X>` and join several with `&`.
- A generic method declares `<T>` before its return type.

### Invariance and wildcards in generics
Generics are **invariant**, so you can't pass a `List<Integer>` as a `List<Number>` and then add a `Double` to it. Wildcards let a method accept more types safely.

| Wildcard | Reads out | Accepts writes of |
| --- | --- | --- |
| `List<?>` | `Object` | Only `null` |
| `? extends Number` | `Number` | Only `null` |
| `? super Integer` | `Object` | `Integer` and subclasses |

### The PECS rule for choosing extends or super
**PECS** stands for Producer Extends, Consumer Super. Use `extends` for a parameter you only read from and `super` for one you only write to.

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

### Type erasure and what generics can't do
**Type erasure** means the compiler checks the types, then replaces `T` with `Object` or its bound and inserts casts. This keeps new code compatible with code from before Java 5.

| Can't do | Use instead |
| --- | --- |
| `List<int>` | `List<Integer>`, `IntStream`, `int[]` |
| `new T()` | `Supplier<T>` or `Class<T>` |
| `new T[n]` | `Array.newInstance`, `toArray(String[]::new)` |
| Overloads differing only in type arguments | Different method names |

### Raw types cause heap pollution
A **raw type** switches off generic checking, so a wrong element only fails where you read it. `Collections.checkedList(list, String.class)` fails on the line that writes it.

### Getting generic types at runtime with Class and TypeReference
Field, method and superclass declarations keep their types in the `.class` file. Code that needs a type at runtime should take it as a parameter.

| Approach | Fits when |
| --- | --- |
| `Class<T>` | Creating arrays, `cast`, `isInstance` |
| `Supplier<T>` | You only need to create objects, no reflection |
| `new TypeReference<List<User>>() {}` | Deserializing JSON, HTTP clients |

### Interview points
- Is `List<Integer>` a `List<Number>`? → No, because generics are invariant.
- Why can't you `add` to a `List<? extends Number>`? → Because it might really be a `List<Double>`.
- What is type erasure? → The compiler checks the types, then removes type arguments from objects.
- Why can't you write `new T()`? → The runtime doesn't know which class `T` is, so pass a `Supplier<T>`.
### Common mistakes
- `var list = new ArrayList<>()` creates an `ArrayList<Object>`, so adding anything compiles.
- `<T> total(List<Item<T>>)` rejects a list that mixes `Item<Integer>` and `Item<String>`.
- Returning `List<? extends Number>` forces every caller to carry the wildcard.
- `readValue(json, List.class)` returns a list of `LinkedHashMap` instead of `User`.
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

A nightly reconciliation job reads 12,000 orders from a JSON file:

```java
List<Order> orders = objectMapper.readValue(json, List.class);
```

The line compiles, with one unchecked warning. The test uses an empty list, so it passes. In production, `orders.get(0).total()` throws a `ClassCastException` saying that a `LinkedHashMap` can't be cast to `Order`. It fails three calls away from where the JSON was read, in a file nobody has touched lately.

## Type erasure removes generic types after compilation

`List.class` only tells Jackson "give me a list". It has no idea the list holds orders, so it builds each element as a `LinkedHashMap`. When that list is assigned to a `List<Order>`, the compiler can't check it, so it warns and lets it through.

At runtime nobody checks either. Java verifies types while compiling and then drops the part inside `<>` from the objects, which is called type erasure. In return, wherever an element is taken out, the compiler inserts a cast for you.

```java
// at runtime both lists share one class
new ArrayList<String>().getClass() == new ArrayList<Integer>().getClass();   // true
```

That is why the error happens at `get()`, where the cast is, while adding the wrong type raises no error. When you see a `ClassCastException` on a line that looks fine, trace back to where that list was filled.

Once this is clear, most of what generics forbid is easy to guess. You can't write `new T()` because at runtime nobody knows which class `T` is. The same goes for `obj instanceof List<String>` on a plain `Object`. And `f(List<String>)` and `f(List<Integer>)` have the same signature after erasure, so they can't live in one class.

## Passing a generic type to Jackson with TypeReference

If you need the type at runtime, pass it in as a value. For JSON that value is a `TypeReference`:

```java
// mind the {}
List<Order> orders = objectMapper.readValue(json, new TypeReference<List<Order>>() {});
```

The `{}` creates an unnamed subclass. The type written in that subclass's declaration is kept in its `.class` file, and Jackson reads it from there. The general name for this trick is a type token.

For a single class, `Class<T>` is enough, as in `readValue(json, Order.class)`. If your generic method has to create new objects, take a `Supplier<T>` and let the caller pass `Order::new`, so there is no reflection involved.

## Choosing extends or super for collection parameters (PECS)

The second common surprise comes when you write a method yourself. You declare a `List<Number>` parameter, someone passes a `List<Integer>`, and the compiler refuses, even though `Integer` is a subclass of `Number`.

It is right to refuse. If it allowed this, your method could call `add(3.14)` and leave a decimal in someone's list of integers. Arrays do allow it: an `Integer[]` can be used as a `Number[]`, storing `3.14` compiles, and you only get an `ArrayStoreException` when it runs.

To accept more and stay safe, say what you are going to do with the parameter:

```java
List<Integer> ints = List.of(1, 2, 3);
// List<Number> nums = ints;            // compile error

// src is only read: extends. dest is only written to: super
static <T> void copyInto(Collection<? super T> dest, Collection<? extends T> src) {
    for (T item : src) dest.add(item);
}
List<Number> numbers = new ArrayList<>();
copyInto(numbers, ints);                // [1, 2, 3]
```

`? extends T` means "some type from `T` down". Whatever comes out can be used as a `T`, but you can't add anything, because you don't know which type it really is. `? super T` is the reverse: adding a `T` always works, and what comes out is only known to be an `Object`. Books call this rule PECS, producer extends, consumer super. If a parameter is both read and written, leave it as plain `T`.

There are two things I avoid. Don't return `List<? extends Number>`, because every caller then has to carry that `?` around. And if `T` appears only once in the signature, it doesn't link any parameters together, so a plain `?` is shorter.

## Handling the compiler's unchecked warnings

For the bug at the start of this post, the compiler did warn us, in one `unchecked` line buried in the build log. Most bugs of this kind come with that warning, usually caused by `List.class`, a `(T)` cast, or a raw type, meaning a `List` written without its `<>`.

I turn on `-Xlint:unchecked` and treat every warning as something to deal with. Where the code really is safe, put `@SuppressWarnings("unchecked")` on that one variable, with a line saying why. An old project with hundreds of warnings can't be cleaned up in a day; in that case, just keep the number from growing.

## Exercises

### Exercise 1: Find the lost type in a readList JSON method

You ask an AI to collect the JSON reading into one method. It gives you this and says "type-safe, uses TypeReference so the type isn't lost". Find the bug, think of a test that turns it red, then fix it.

```java
static <T> List<T> readList(String json) throws IOException {
    return MAPPER.readValue(json, new TypeReference<List<T>>() {});
}

List<Order> orders = readList(body);
Order first = orders.get(0);
```

::::deep[Solution to Exercise 1]
The unnamed subclass records exactly what the code says, which is `List<T>`. There, `T` is only a name and not yet `Order`. Every caller shares that same subclass, so Jackson doesn't know what `T` is, treats it as `Object`, and hands back `LinkedHashMap`s again.

The test `assertInstanceOf(Order.class, readList(json).get(0))` goes red. A test that only checks `size()` stays green, and that is how this bug gets through.

Fix it by making the caller supply the type: `static <T> List<T> readList(String json, Class<T> type)`, which builds the full type with `MAPPER.getTypeFactory().constructCollectionType(List.class, type)`. Or let callers pass their own `TypeReference<List<Order>>`.
::::

### Exercise 2: Trace a ClassCastException in the revenue report

The nightly report failed 3 times this week, each time after the legacy CSV import job ran. The log says `ClassCastException: class java.lang.String cannot be cast to class billing.Invoice at billing.ReportService.sumTotals(ReportService.java:41)`. Line 41 is `for (Invoice inv : invoices)`, and nobody has touched the file in 6 months. Last week a method called `LegacyCsvImporter.importInto(List rows)` was merged. Where is the bug, what do you do in the first 15 minutes, and what is the real fix?

::::deep[Solution to Exercise 2]
`importInto(List rows)` receives the `List<Invoice>` as a raw type and `add`s strings to it; the compiler only warns. The `for` loop in `ReportService` is the first place with a cast, so the stack trace points there. A list declared with one type and holding another is called heap pollution.

In the first 15 minutes, wrap the list before giving it to the importer: `Collections.checkedList(invoices, Invoice.class)`. It checks the type on every `add`, so the error now appears on the line that writes the wrong thing. If the report is urgent, pause the import job and rerun it.

The real fix is to change the signature to `importInto(Collection<? super Invoice> rows)` and turn each CSV row into an `Invoice` before adding it. Add `-Xlint:unchecked -Werror` to the build so the next one can't be merged.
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
