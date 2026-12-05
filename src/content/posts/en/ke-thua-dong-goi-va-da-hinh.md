---
title: "Inheritance, encapsulation and polymorphism: adding a new type without editing old code"
description: "Why adding one customer tier meant editing nine files: put behavior in the right type with polymorphism, guard invariants with encapsulation, prefer composition to inheritance, how overloading and overriding pick a method, and how to review a class hierarchy an AI wrote."
date: 2026-11-17
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [inheritance, encapsulation, polymorphism, dynamic-dispatch, method-overloading, downcasting]
---

> **Object-oriented programming** series: [1. Classes, objects, access modifiers](/en/posts/lap-trinh-huong-doi-tuong) · [2. Immutability, equals/hashCode, final](/en/posts/bat-bien-equals-hashcode-va-final) · **3. Inheritance, encapsulation, polymorphism** · [4. Abstract classes and interfaces](/en/posts/abstract-class-va-interface) · [5. Wrappers, BigDecimal, String](/en/posts/wrapper-bigdecimal-va-string)

:::summary
```mermaid
flowchart LR
  C["Caller:<br/>policy.feeFor(amount)"] --> I{{"FeePolicy"}}
  I --> F["FlatFee"]
  I --> P["PercentFee"]
  I -.-> X["New type:<br/>add a class, callers unchanged"]
```

- When behaviour lives outside the type (`if` chains by type), every new type means editing every branch.
- **Polymorphism**: one call, each type runs its own version; **encapsulation**: the object guards its own invariants.
- **Inheritance** is the tightest coupling; default to interfaces and composition, and `extend` only when the subclass can replace the parent.
- Overloads are chosen at compile time by the **declared** type; overrides at runtime by the **actual** type.
- Fields and `static` methods aren't polymorphic, only hidden.

**Read on if:** your code repeats `if (type == ...)` across files, or you're about to review an AI-generated `extends` hierarchy.
:::

::::sheet
### The four OOP properties
OOP has four properties. This post covers **encapsulation**, **inheritance** and **polymorphism**; abstraction (abstract classes, interfaces) comes in part 4.

```mermaid
flowchart TD
  O(("OOP")) --> E["Encapsulation: hide state, expose behaviour"]
  O --> I["Inheritance: reuse, is-a relation"]
  O --> P["Polymorphism: one call, many behaviours"]
  O --> A["Abstraction: expose only what's needed"]
```

### Inheritance with extends and super
A subclass extends a superclass in an **"is-a"** relation: a `Dog` is an `Animal`. It is the **tightest** coupling between two classes.

| Rule | Meaning |
| --- | --- |
| `super(...)` | Calls the parent constructor; before Java 25 it must be the first statement |
| Parent's `private` fields | Exist in the object, not directly accessible |
| Single inheritance | One `extends`, many `implements` |
| Constructors | Not inherited |

### Prefer composition
Extending a concrete class ties the subclass to the parent's **implementation details**. Inherit only for true is-a where the subclass can replace the parent (**Liskov**).

- `InstrumentedSet extends HashSet`: `addAll` calls `add`, double count
- `Stack extends Vector` exposes `add(index, e)`, breaking LIFO
- `Square extends Rectangle` with setters: `area()` gives 16, not 20
- Fix: immutable shapes, or a shared `sealed interface Shape`

### Real encapsulation
Encapsulation means guarding **invariants** (rules that always hold) through behaviour, not getters and setters for every field. Tell the object, don't ask for its data.

```java
class Account {
  private BigDecimal balance = BigDecimal.ZERO;
  void withdraw(BigDecimal amount) {
    if (balance.compareTo(amount) < 0)
      throw new IllegalStateException("insufficient");
    balance = balance.subtract(amount);
  }
}
```

### Overloading vs overriding
**Overloads** are chosen at compile time by the arguments' declared types; **overrides** are chosen at runtime by the object's actual type (dynamic dispatch).

| | Overloading | Overriding |
| --- | --- | --- |
| Signature | Different parameter list | Same name, same parameters |
| Chosen by | Declared argument types | Actual object type |
| `static`, `private`, `final` | Can overload | Can't override |

### Declared type vs actual type
The **declared type** decides which methods you can call; the **actual type** decides which version runs. Upcasts are always safe; a wrong downcast throws `ClassCastException`.

```java
Animal a = new Dog();  // upcast
a.sound();             // "Woof": actual type decides
// a.wagTail();        // compile error
if (a instanceof Dog dog) {  // Java 16
  dog.wagTail();
}
Dog x = (Dog) new Cat(); // ClassCastException
```

### Remember
- Prefer composition by default; inherit only for true is-a.
- Always write `@Override` so the compiler catches typos.
- Fields and `static` methods aren't polymorphic, only hidden.
- `instanceof` chains everywhere signal missing polymorphism.
### Interview points
- Overloading vs overriding? → Overload at compile time, override at runtime by actual type.
- Can a static method be overridden? → No, it's hidden by the declared type.
- What's wrong with `Square extends Rectangle`? → Setters break Liskov; immutable shapes are fine.
### Common mistakes
- `list.remove(1)` on a `List<Integer>` removes index 1, not the value 1.
- Calling getters and setters for every field encapsulation: same as public fields.
- Drawing UML inheritance arrows parent to child; they point child to parent.
::::

::::lab
**Task:** Add per-tier transfer fees to MiniWallet (Phase 0, `wallet-core`, package `miniwallet.core.fee`): pick the fee through polymorphism with no `if`/`else`, then break the ledger's encapsulation.

**Write yourself:** `FeePolicy`, `Tier`, `Account`, `FeeTransferService`, `FeeDemo` · **Agent may help with:** the test skeleton.

1. Create interface `FeePolicy` with `Money feeFor(Money amount)` and three records: `FlatFee` (1,100 VND), `PercentFee` (0.5%, rounded HALF_UP), `NoFee`.
2. Create enum `Tier` (`STANDARD`, `PREMIUM`, `VIP`), each constant carrying a `FeePolicy`; no `switch` on the tier anywhere.
3. Write an `Account` that owns a `List<LedgerEntry>`, invariant `balance == sum of entries`; `entries()` returns `List.copyOf`.
4. Write `transfer(fromId, toId, amount)`: the sender pays amount plus fee, the fee goes to account `FEE`.
5. Write `FeeDemo` sending 200,000 VND from each tier, then call `entries().add(...)` from outside and print balance next to ledger sum.
6. Write tests for each policy and for "covers the amount but not the fee"; run `mvn test`.

### What you should see
```text
STANDARD -> B 200000.00 VND, fee 1100.00 VND, balance 798900.00 VND
PREMIUM  -> B 200000.00 VND, fee 1000.00 VND, balance 799000.00 VND
VIP      -> B 200000.00 VND, fee 0.00 VND, balance 800000.00 VND
FEE account: 2100.00 VND
caller add -> UnsupportedOperationException
balance 798900.00 VND | ledger sum 798900.00 VND | equal: true
[INFO] Tests run: 6, Failures: 0, Errors: 0, Skipped: 0
```

### Break it
Make `entries()` return the `entries` field itself: the demo prints `balance 798900.00 VND | ledger sum 1298900.00 VND | equal: false` and `callerCannotChangeLedger` goes red. The field is still `private`, but the getter leaked the list.

### Questions the agent asks you
- Add a `CORPORATE` tier that is free under 1 million: which files change, and which principle is that?
- How do `List.copyOf` and `Collections.unmodifiableList` differ once `Account` appends another entry?
- `VipAccount extends Account` overrides `debit` to allow a negative balance: does that break Liskov?
::::

## 1. The problem

Transfer fees are computed with `if (tier == STANDARD) ... else if (tier == PREMIUM) ...` in **9 files**. Adding a `CORPORATE` tier, the AI edits 8 files and reports done. The 9th, invoice export, falls into `else` and charges 0: **1,200 free transactions** in a week.

## 2. Key idea

When behaviour by type lives **outside** the type, every new type means editing every branch. Put it **inside** the type and a new type is just a new class.

| Idea | What it does | In other languages |
| --- | --- | --- |
| Polymorphism | one call, each type runs its own version | Go: implicit interfaces; Rust: traits |
| Encapsulation | the object guards its invariants, logic doesn't leak out | Go: lower-case fields |
| Inheritance | subclasses reuse parent code, an "is-a" relationship | Go and Rust have no class inheritance |

Inheritance is just one route to polymorphism, and the most tightly coupled: subclasses depend on the parent's implementation details (the *fragile base class*). Getters and setters for every field aren't encapsulation: encapsulation means putting **behaviour** in the object (*tell, don't ask*).

### 2.1 Which approach?

Order of preference: interface + composition → `sealed` + `switch` → `extends` an abstract class → `extends` a concrete class.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Interface + one class per type | behaviour belongs to the type, the set is open (strategies, plugins) | there's only one implementation "for future extension" |
| `sealed` + pattern `switch` | the set is closed, the logic belongs to the handler (mapping to HTTP) | outsiders need to add types |
| `extends` | truly "is-a" **and** the subclass can replace the parent everywhere (Liskov) | just to reuse a few methods |

The **declared type** (left of `=`) decides which methods and overloads you can call; the **actual type** decides which override runs.

## 3. In Java

An interface for polymorphism, a `record` per type.

```java
interface FeePolicy { BigDecimal feeFor(BigDecimal amount); }

record FlatFee(BigDecimal fee) implements FeePolicy {
    public BigDecimal feeFor(BigDecimal amount) { return fee; }
}
record PercentFee(BigDecimal rate) implements FeePolicy {
    public BigDecimal feeFor(BigDecimal amount) {
        return amount.multiply(rate).setScale(2, RoundingMode.HALF_UP);
    }
}

class Account {                                       // encapsulation: the invariant lives in one place
    private BigDecimal balance = BigDecimal.ZERO;
    void withdraw(BigDecimal amount) {
        if (balance.compareTo(amount) < 0) throw new IllegalStateException("insufficient");
        balance = balance.subtract(amount);
    }
}

BigDecimal fee = policy.feeFor(amount);               // a new fee type doesn't touch this line
```

Other languages: C# needs `virtual`/`override` because methods aren't virtual by default; TypeScript doesn't need `implements`.

::::deep[Overloads, overrides, hidden fields and Liskov]
- An override can't narrow access or throw broader checked exceptions; `private` and `static` methods can't be overridden.
- Overloads are chosen at compile time by the argument's **declared** type: with `print(Object)` and `print(String)`, calling with an `Object` variable that holds a string runs the `Object` version.
- `List<Integer>.remove(1)` calls the `remove(int index)` overload and removes by position; to remove the value use `remove(Integer.valueOf(1))`.
- Fields aren't polymorphic: a subclass field with the same name only **hides** the parent's; `Animal a = new Dog(); a.name` reads `Animal`'s field.
- **Liskov**: a subclass must be usable wherever the parent is. `Square extends Rectangle` breaks when `Rectangle` has `setWidth`: setting width 5 and height 4 on a square no longer gives area 20. Immutable records (no setters) make that relationship safe again.
- A bad downcast throws `ClassCastException` at runtime; use the pattern `if (a instanceof Dog d)` instead of a bare cast.
::::

## 4. Working with AI

**Hand to AI:** turning `if (type == ...)` chains into an interface + one class per type, tests for each type.

**Check in AI-written code:**

- [ ] No `if`/`switch` by type repeated across files; type-specific behaviour lives in the type.
- [ ] `extends` only when the subclass can replace the parent everywhere; composition for reuse.
- [ ] No setters for every field; business methods guard invariants.
- [ ] No silent `default` returning a value for unknown types.

## 5. Exercises

### Exercise 1: Review `Square extends Rectangle`

The AI wrote this, saying "a square is a rectangle, so inherit for reuse". Find the bug, name a test that proves it, fix it.

```java
class Rectangle {
    protected int width, height;
    void setWidth(int w) { width = w; }
    void setHeight(int h) { height = h; }
    int area() { return width * height; }
}
class Square extends Rectangle {
    @Override void setWidth(int w) { width = w; height = w; }
    @Override void setHeight(int h) { width = h; height = h; }
}
```

::::deep[Solution to Exercise 1]
It violates **Liskov**: code using a `Rectangle` expects `setWidth(5); setHeight(4)` to give area 20; with a `Square` it gives 16. "A square is a rectangle" holds for properties, not for classes with state-changing behaviour.

Test: `void resize(Rectangle r) { r.setWidth(5); r.setHeight(4); assertEquals(20, r.area()); }` called with `new Square()`: fails.

Fix: drop the setters, use immutable records `record Rect(int w, int h)` and `record Square(int side)`, both implementing `sealed interface Shape { int area(); }`. Resizing creates a new object.
::::

### Exercise 2: Choose an interface or sealed

Transfer fees have 4 tiers; soon partners will add their own tiers through plugins. The AI proposes `sealed interface FeePolicy permits Standard, Premium, Vip, Corporate` with a `switch` in the service. Choose, explain, and say when sealed is the better fit.

::::deep[Solution to Exercise 2]
Choose an **open interface** (not sealed), one class per tier with `feeFor`: partners add tiers without touching your code, and callers only know `policy.feeFor(amount)`.

Sealed + `switch` is right when **you own** the set of types and the logic belongs to the handler rather than the type: for example mapping a `PaymentResult` to an HTTP status. Then adding a subtype is a compile error in every unhandled `switch`, which is exactly what you want.
::::

## Summary

- Put type-specific behaviour in the type, don't scatter `if`s by type.
- Polymorphism: one call, each type runs its own version.
- Encapsulation is behaviour guarding invariants, not getters and setters for every field.
- Interfaces and composition first; `extends` only when Liskov holds.
- The declared type picks the overload; the actual type picks the override.

Read more: [Part 4: Abstract classes and interfaces](/en/posts/abstract-class-va-interface).

## Useful phrases for interviews

- "Encapsulation isn't about getters and setters; it's about **putting the behavior next to the data** it protects."
- "I **favor composition over inheritance** unless there's a true is-a relationship that respects Liskov substitution."
- "Overloading is **resolved at compile time**, while overriding uses **dynamic dispatch** at runtime."
- "The **declared type decides what I can call**; the **runtime type decides what actually runs**."
- "If I keep **downcasting**, it's a sign the behavior belongs in the type itself, or in a sealed switch."
- "**Constructors aren't inherited**; the subclass calls `super(...)` explicitly or relies on the implicit no-arg call."
- "**Fields aren't polymorphic**: a field with the same name in the subclass only hides the parent's."
- "When several overloads match, the compiler prefers **widening over boxing, and boxing over varargs**."
- "A square is a rectangle **mathematically**, but with setters it **can't honor the rectangle's contract**, so I'd model them as immutable siblings."
