---
title: "Inheritance, encapsulation and polymorphism: adding a new type without editing old code"
description: "The transfer fee is worked out with an if in 9 files. Add one customer tier, miss one file, and 1,200 transfers go through without a fee. Take that if apart to understand polymorphism, encapsulation, and why extends deserves some caution."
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
Let each type know how to do its own calculation, and adding a type means adding one class while the callers stay as they are. That is polymorphism. Encapsulation means an object keeps its data together with the rules for that data. Inheriting with `extends` ties two classes together very tightly, so use it only when the subclass can stand in for the parent everywhere.
:::

::::sheet
### The four OOP properties
OOP has four properties: encapsulation, inheritance, polymorphism and abstraction. This post covers the first three; abstraction comes in part 4.

```mermaid
flowchart TD
  O(("OOP")) --> E["Encapsulation: hide state, expose behaviour"]
  O --> I["Inheritance: reuse, is-a relation"]
  O --> P["Polymorphism: one call, many behaviours"]
  O --> A["Abstraction: expose only what's needed"]
```

### Inheritance with extends and super
A subclass is a kind of its parent class, as a `Dog` is an `Animal`. Inheritance ties the two classes together very tightly.

| Rule | Meaning |
| --- | --- |
| `super(...)` | Calls the parent constructor; before Java 25 it must be the first statement |
| Parent's `private` fields | Exist in the object, but the subclass can't access them directly |
| Single inheritance | Only one `extends`, many `implements` |
| Constructors | Not inherited |

### Use composition instead of extends
Inheritance makes the subclass depend on the code inside its parent. Use `extends` only when the subclass can replace the parent everywhere (the **Liskov principle**).

- `InstrumentedSet extends HashSet` counts twice because `addAll` calls `add`
- `Stack extends Vector` exposes `add(index, e)`, so you can insert in the middle
- `Square extends Rectangle` with setters gives an `area()` of 16 instead of 20
- The fix is to drop the setters and share a `sealed interface Shape`

### Encapsulation keeps the rules with the data
**Encapsulation** means an object keeps its data together with its rules. Callers use `withdraw` instead of subtracting from the balance themselves.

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

### Overloads are chosen at compile time, overrides at runtime
An overload is chosen by the declared types of the arguments. An override is chosen by the object's actual type, which is called **dynamic dispatch**.

| | Overloading | Overriding |
| --- | --- | --- |
| Signature | Different parameter list | Same name, same parameters |
| Chosen by | Declared argument types | Actual object type |
| `static`, `private`, `final` | Can overload | Can't override |

### Declared type, actual type and casting
The declared type decides which methods you can call, and the actual type decides which version runs. Upcasts are always safe; a wrong downcast throws `ClassCastException`.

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
- Choose composition first; inherit only when the subclass can replace the parent.
- Always write `@Override` so the compiler reports a mistyped name.
- Fields and `static` methods aren't polymorphic, only hidden.
- Many scattered `instanceof` chains usually call for polymorphism.
### Interview points
- How do overloading and overriding differ? → Overloads are chosen at compile time, overrides at runtime by actual type.
- Can a `static` method be overridden? → No, it is only hidden, based on the declared type.
- What's wrong with `Square extends Rectangle`? → Setters break the Liskov principle; without them it is safe.
### Common mistakes
- `list.remove(1)` on a `List<Integer>` removes the element at index 1, not the value 1.
- Writing getters and setters for every field and calling that encapsulation.
- Drawing UML inheritance arrows from parent to child instead of child to parent.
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

```java
BigDecimal fee;
if (tier == Tier.STANDARD)     fee = new BigDecimal("1100");
else if (tier == Tier.PREMIUM) fee = amount.multiply(new BigDecimal("0.005"));
else                           fee = BigDecimal.ZERO;   // VIP
```

This transfer fee code sits in 9 files. The company adds a `CORPORATE` tier, and an AI changes 8 files and says it is done. In the 9th, `CORPORATE` falls into `else` and gets a fee of 0. It takes a week for someone to notice, and by then 1,200 transfers have gone through without a fee.

## Replace an if chain with polymorphism and an interface

**Let each kind of fee know its own calculation, and adding a type means adding one class while the callers stay as they are.**

```java
interface FeePolicy { BigDecimal feeFor(BigDecimal amount); }

record FlatFee(BigDecimal fee) implements FeePolicy {
    @Override public BigDecimal feeFor(BigDecimal amount) { return fee; }
}
record PercentFee(BigDecimal rate) implements FeePolicy {
    @Override public BigDecimal feeFor(BigDecimal amount) {
        return amount.multiply(rate).setScale(2, RoundingMode.HALF_UP);
    }
}

BigDecimal fee = policy.feeFor(amount);   // replaces the whole if chain
```

An interface says which methods a class must have. A `record` is a short way to write a class that only holds a few values that never change. When the same call makes each type run its own version, that is polymorphism:

| Object in `policy` | `policy.feeFor(200,000)` |
| --- | --- |
| `FlatFee` | 1,100 |
| `PercentFee` 0.5% | 1,000 |

```mermaid
flowchart LR
  C["Caller:<br/>policy.feeFor(amount)"] --> I{{"FeePolicy"}}
  I --> F["FlatFee"]
  I --> P["PercentFee"]
  I -.-> X["New type:<br/>add a class, callers unchanged"]
```

Connect each customer tier to a fee in the `Tier` enum, with every tier carrying its own `FeePolicy`. A new tier without a fee won't compile.

## Overrides are chosen at runtime, overloads at compile time

**The declared type decides which methods you can call and picks the overload. The object's actual type decides which override runs.**

| | Overriding | Overloading |
| --- | --- | --- |
| What it is | A subclass rewrites a method of its parent class or interface | Several methods share a name but take different parameters |
| Example | `FeePolicy policy = new PercentFee(rate)`, `feeFor` runs the `PercentFee` version | `Object x = "hello"`, `print(x)` runs `print(Object o)`, not `print(String s)` |

- `policy.rate()` is an error even though `PercentFee` has that method, because the compiler only looks at the declared type `FeePolicy`.
- With `@Override`, the compiler tells you at once if you mistype the method name.

## Use encapsulation so Account checks its own balance

**Encapsulation means an object keeps its data together with the rules for that data, so no caller can forget a check.**

```java
class Account {
    private BigDecimal balance = BigDecimal.ZERO;
    void withdraw(BigDecimal amount) {
        if (balance.compareTo(amount) < 0) throw new IllegalStateException("insufficient");
        balance = balance.subtract(amount);
    }
}
```

If `Account` only had `getBalance` and `setBalance`, the field would still be `private`, but the rule "never withdraw more than the balance" would live with each caller. When a class is all getters and setters, look for where its rules are kept.

## Use composition instead of extends to reuse code

**Inheritance makes the subclass depend on the code inside its parent, so choose composition first.**

| Approach | Counter after `addAll` with 3 elements on a counting `HashSet` |
| --- | --- |
| `extends HashSet`, override `add` and `addAll` to count | 6, because `addAll` in `HashSet` calls `add` for every element |
| Keep a `HashSet` in a field and call it (composition) | This bug can't happen |

You didn't write the code inside the parent, and it may change in the next Java version.

Use `extends` only when the subclass can take the parent's place anywhere and the code there still works. This is the Liskov substitution principle, and exercise 1 shows what breaking it looks like.

## Exercises

### Exercise 1: Review `Square extends Rectangle`

An AI writes these two classes and explains: "a square is a rectangle, so inheriting saves code". Find the bug, think of a test that proves it, then fix it.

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
Anyone holding a `Rectangle` who sets the width to 5 and then the height to 4 expects an area of 20. Hand them a `Square` and they get 16, because setting the height also changed the width. In mathematics a square is a rectangle. In this code, `Rectangle` also promises that its two sides can change independently, and `Square` can't keep that promise.

Test: `void resize(Rectangle r) { r.setWidth(5); r.setHeight(4); assertEquals(20, r.area()); }`, called with `new Square()`, fails.

To fix it, drop the setters. Write `record Rect(int w, int h)` and `record Square(int side)`, both implementing `sealed interface Shape { int area(); }`. To change the size, create a new object.
::::

### Exercise 2: Choose a normal interface or a sealed interface

There are 4 fee tiers today, and soon partners will be able to add their own through plugins. The AI suggests `sealed interface FeePolicy permits Standard, Premium, Vip, Corporate` with a `switch` in the service. `sealed` means that only the classes named after `permits` may implement the interface. Do you go along with it, and when is `sealed` the right choice?

::::deep[Solution to Exercise 2]
No. Partners can't add their classes to a `permits` list that lives in your code. Use a normal interface with one class per tier, each with its own `feeFor`, and callers that only know `policy.feeFor(amount)`.

`sealed` fits when you decide how many types there are, and the handling doesn't belong to the types themselves. Turning a `PaymentResult` into an HTTP status is one example: add a new kind of result, and every `switch` that doesn't handle it stops compiling, which is what you want.
::::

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
