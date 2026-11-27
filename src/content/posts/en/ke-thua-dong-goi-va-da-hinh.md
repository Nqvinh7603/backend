---
title: "Inheritance, encapsulation and polymorphism: adding a new type without editing old code"
description: "Why adding one customer tier meant editing nine files: put behavior in the right type with polymorphism, guard invariants with encapsulation, prefer composition to inheritance, how overloading and overriding pick a method, and how to review a class hierarchy an AI wrote."
date: 2026-11-17
area: oop-design
level: mid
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
  I --> N["NoFee"]
  I -.-> X["New type:<br/>add a class, caller unchanged"]
```

- When type-dependent behavior lives outside the type (an `if` chain per type), every new type means editing every branch.
- **Polymorphism**: one call, each type runs its own version; **encapsulation**: the object guards its own invariants.
- Inheritance is the tightest coupling; default to interfaces and composition, `extends` only when the subclass can stand in for the parent (Liskov).
- Overloading is picked at compile time by the **declared** type; overriding at runtime by the **actual** type.
- Fields and `static` methods aren't polymorphic, only hidden; `list.remove(1)` on a `List<Integer>` removes by index.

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

## 1. The real problem

Transfer fees are computed with `if (tier == STANDARD) ... else if (tier == PREMIUM) ...` in 9 files. To add a `CORPORATE` tier, an AI edits 8 files and reports done. The ninth, invoice export, falls through to `else` and charges 0: 1,200 free transfers in a week.

## 2. Why old code has to change

**Key idea:** when type-dependent behavior lives **outside** the type, every new type means editing every branch; put it **inside** the type and a new type touches one place.

```mermaid
flowchart TB
  subgraph Outside["Behavior outside the type"]
    T["New type"] --> F1["FeeService: if/else"]
    T --> F2["Invoice: if/else"]
    T --> F3["Report: if/else"]
  end
  subgraph Inside["Behavior inside the type"]
    T2["New type"] --> K["class CorporateFee<br/>implements FeePolicy"]
    G["Every caller"] --> I["policy.feeFor()"]
  end
```

Three OOP ideas solve exactly this, and none of them is specific to Java:

| Idea | What it does | In other languages |
| --- | --- | --- |
| **Polymorphism** | one call, each type runs its own version | Go: implicit interfaces; Rust: traits; TypeScript: structural interfaces |
| **Encapsulation** | the object guards its invariants, logic doesn't leak outside | Go: lowercase fields; modules hide details |
| **Inheritance** | a subclass reuses the parent's code, an "is-a" relationship | Go and Rust have **no** class inheritance, only interfaces and embedding (composition) |

Inheritance is just one way to get polymorphism, and the most tightly coupled: the subclass depends on the parent's implementation details (*fragile base class*).

## 3. Mental model

**Key idea:** ask "which types does this behavior vary by, and who owns that set of types"; then pick the loosest coupling that works.

Order of choice: interface + composition → `sealed` + exhaustive `switch` → `extends` an abstract class → `extends` a concrete class.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Interface + one class per type | behavior belongs to the type, the set is open (plugins, strategies) | there's only one implementation "for future extension" |
| `sealed` + pattern `switch` | the set is closed and the logic belongs to the handler (mapping to HTTP, DTOs) | outsiders need to add types |
| Composition (wrap and delegate) | reusing behavior from an existing class | it truly is "is-a" and you need polymorphism |
| `extends` | genuine "is-a" **and** the subclass can replace the parent everywhere (Liskov) | only to reuse a few methods; the parent has setters the child must restrict |
| An `instanceof` chain | at the edges: `equals(Object)`, classifying exceptions | business logic spread across many places |

Two rules to know when reading a call: the **declared type** (left of `=`) decides which methods *can be called* and which overload is chosen; the object's **actual type** decides which override runs.

## 4. In Java

**Key idea:** an interface for polymorphism, a `record` per type, business methods that guard invariants; the caller never knows the concrete type.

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

class Account {                                       // encapsulation: the invariant in one place
    private BigDecimal balance = BigDecimal.ZERO;

    void withdraw(BigDecimal amount) {
        if (balance.compareTo(amount) < 0) throw new IllegalStateException("insufficient");
        balance = balance.subtract(amount);
    }
}

// The caller: a new fee type doesn't change this line
BigDecimal total = amount.add(policy.feeFor(amount));
```

Other languages: Go uses implicit interfaces and struct embedding; C# needs `virtual`/`override` because methods aren't virtual by default; TypeScript doesn't need `implements`. The code in this post was run on JDK 21.

::::deep[The four pillars of OOP]
**Key idea:** encapsulation, inheritance, polymorphism and abstraction; this post covers the first three, abstraction is in [part 4](/en/posts/abstract-class-va-interface).

```mermaid
flowchart LR
  OOP((OOP)) --> E[Encapsulation<br/>hide state, expose behavior]
  OOP --> I[Inheritance<br/>reuse, is-a]
  OOP --> P[Polymorphism<br/>one call, many implementations]
  OOP --> A[Abstraction<br/>expose only what matters]
```
::::

::::deep[Inheritance]
**Key idea:** a subclass extends a parent in an **"is-a"** relationship (a `Dog` is an `Animal`); Java allows one parent class, and inheritance should be used sparingly.

```java
class Animal {
    private final String name;
    protected Animal(String name) { this.name = name; }
    public String name() { return name; }
    public String sound() { return "..."; }
}

class Dog extends Animal {
    private final String breed;

    Dog(String name, String breed) {
        super(name);                 // before Java 25: must be the first statement
        this.breed = breed;
    }

    @Override
    public String sound() { return "Woof"; }

    public String describe() {
        return name() + " (" + breed + ") says " + sound() + "; its parent says " + super.sound();
    }
}
```

| Rule | Detail |
| --- | --- |
| `super(...)` / `super.method()` | Calls the parent constructor / the parent's version of a method; leave it out and the compiler inserts a no-arg `super()` |
| The parent's `private` fields | Still *exist* in the subclass object, but are reached only through `public`/`protected` methods |
| Single inheritance | One `extends`, many `implements`; every class implicitly extends `java.lang.Object` |

:::pitfall[Extending a concrete class couples you to its implementation]{level=mid}
This is the *fragile base class* problem: change the parent's internals and the subclass breaks.

- `class InstrumentedSet extends HashSet` overrides both `add` and `addAll` to count; `HashSet.addAll` calls `add` internally, so every element is counted twice.
- `Stack extends Vector` in the JDK: `Stack` exposes `add(index, e)` and breaks LIFO.
:::

:::tradeoff[Composition vs inheritance]{level=mid}
**Favor composition** (wrap an object and delegate to it). Inherit only for a genuine is-a that respects the **Liskov Substitution Principle**: anywhere a parent is used, a child must work without changing the behavior.
:::
::::

::::deep[Inheritance rules in detail]
- Constructors are **not inherited**. A `final class` (like `String`) can't be extended; a `final` method can't be overridden.
- `this` refers to the current object.
- If the parent has no no-arg constructor and the subclass doesn't call the right `super(...)`, it fails to compile; a subclass declares its own constructors.
- Single inheritance avoids the "diamond problem".
- `static` members are inherited (reachable through the subclass name) but not polymorphic.
- Since Java 25 (JEP 513) you may put some statements *before* `super(...)`, for example argument validation. They may not use `this`, except to assign fields declared in that same class.
- The advice "don't extend classes casually" is right, for the two reasons above. The famous Liskov counterexample: `Square extends Rectangle` (right below).
::::
::::deep[Example: the quadrilateral tree and the limits of "is-a"]
**Key idea:** a mathematical "is-a" isn't enough for a safe class hierarchy: math talks about **properties**, classes also carry state-changing **behavior**.

```mermaid
classDiagram
  direction BT
  class Quadrilateral
  class Parallelogram
  class Rectangle
  class Rhombus
  class Square
  Quadrilateral <|-- Parallelogram
  Parallelogram <|-- Rectangle
  Parallelogram <|-- Rhombus
  Rectangle <|-- Square
```

:::pitfall[UML inheritance arrows point from the subclass to the parent]{level=junior}
Generalization is a solid line with a **hollow triangle at the parent's end**, running from `Square` to `Rectangle`, because the `extends` lives in the subclass's code. Arrows from parent to child make a taxonomy chart, not UML.
:::

:::pitfall[`Square extends Rectangle` breaks Liskov once shapes have setters]{level=mid}
If `Rectangle` has independent `setWidth`/`setHeight`, `Square` must change both sides, so code correct for `Rectangle` breaks on a `Square`:

```java
static void stretch(Rectangle r) {
    r.setWidth(5);
    r.setHeight(4);
    assert r.area() == 20;   // with a Square: setHeight(4) also changes the width, area() = 16
}
```

The fix: make shapes **immutable** (records, "resizing" returns a new object), or have them implement a common `sealed interface Shape` instead of extending each other.
:::
::::

::::deep[The safe version: sealed interface and records (run on JDK 21)]
The tree in the diagram: the quadrilateral is the root; a parallelogram is a quadrilateral; rectangles and rhombuses are parallelograms; a square is a rectangle. Arrows go from the subclass up to the parent: the child knows its parent, the parent doesn't know its children. With no state-changing operations left, "a square is a rectangle" is safe again.

```java
sealed interface Shape permits Rect, Sq { double area(); }

record Rect(double width, double height) implements Shape {
    public double area() { return width * height; }
    Rect withWidth(double w) { return new Rect(w, height); }   // returns a new object
}

record Sq(double side) implements Shape {
    public double area() { return side * side; }
    Rect asRect() { return new Rect(side, side); }             // to "stretch" it, convert to a Rect
}

Sq sq = new Sq(3);
Rect wider = sq.asRect().withWidth(5);
System.out.println(sq.area() + " " + wider.area());          // 9.0 15.0, and sq is unchanged
```
::::
::::deep[Encapsulation]
**Key idea:** hide state and allow changes only through controlled methods, so the object always upholds its *invariants* (such as "the balance never goes negative").

:::pitfall[Getters and setters for every field is not encapsulation]{level=mid}
Private fields with a setter for each one are **no different from public fields**. Real encapsulation moves *behavior* into the object (*tell, don't ask*):

```java
// Not encapsulated: the business rule lives outside, and anyone can make the balance negative
account.setBalance(account.getBalance() - amount);

// Encapsulated: the "balance never goes negative" invariant is guarded in exactly one place
public class Account {
    private BigDecimal balance = BigDecimal.ZERO;

    public void withdraw(BigDecimal amount) {
        if (amount.signum() <= 0) throw new IllegalArgumentException("amount must be > 0");
        if (balance.compareTo(amount) < 0) throw new IllegalStateException("insufficient funds");
        balance = balance.subtract(amount);
    }

    public BigDecimal balance() { return balance; }
}
```
:::

Likewise, area logic should **belong to each shape's class**, not to an outside `if (shape is Circle) ... else if (shape is Square) ...` chain. That is polymorphism.
::::

::::deep[Polymorphism]
**Key idea:** the same call behaves differently depending on the object; overloading is picked at compile time, overriding at runtime.

| | Overloading | Overriding |
| --- | --- | --- |
| Kind | Compile-time (static) | Runtime (dynamic dispatch) |
| Signature | Same name, **different parameter lists** | **Same name and parameters**; return type identical or a subtype (covariant) |
| Chosen by | The *declared* types of the arguments | The *actual* runtime type of the object |
| `static`/`private`/`final` | Can be overloaded | Can't be overridden |

```java
abstract class Shape {
    abstract double area();
}
class Circle extends Shape {
    private final double r;
    Circle(double r) { this.r = r; }
    @Override double area() { return Math.PI * r * r; }
}
class Rect extends Shape {
    private final double w, h;
    Rect(double w, double h) { this.w = w; this.h = h; }
    @Override double area() { return w * h; }
}

List<Shape> shapes = List.of(new Circle(1), new Rect(2, 3));
double total = 0;
for (Shape s : shapes) total += s.area();   // the JVM picks area() by each object's real type
```

Add a `Triangle` and that loop **doesn't change**: the **Open/Closed Principle**, open for extension, closed for modification.

| Override rule | Detail |
| --- | --- |
| Signature | Just **the name plus the parameter types**; the return type must be the same or a subtype |
| `@Override` | Always add it: a typo becomes a compile error instead of a silent overload |

:::pitfall[Static methods are hidden, not overridden]{level=mid}
A `static` method with the same signature in a subclass only **hides** the parent's; which one runs depends on the *declared* type.

```java
class Parent { static String who() { return "Parent"; } }
class Child extends Parent { static String who() { return "Child"; } }
Parent p = new Child();
p.who();   // "Parent": statics are resolved by declared type, with no dynamic dispatch
```
:::

:::pitfall[`list.remove(1)` on a `List<Integer>` removes by index]{level=junior}
`remove(int index)` is a closer match than `remove(Object o)`, so it removes **the element at index 1**. To remove the value 1: `list.remove(Integer.valueOf(1))`.
:::
::::

::::deep[Overload resolution rules and dynamic dispatch under the hood]
An override can't narrow access (a `public` parent method can't become `protected`) and can't throw broader checked exceptions; `private` methods can't be overridden because subclasses can't see them.

Overloads live in the same class, or a subclass adds another variant; an override is a subclass redefining a parent or interface method.

*Compile time* is when `javac` (and your IDE's red squiggles) checks types; *runtime* is when the JVM executes the bytecode. Overload selection, calling a missing method and assigning the wrong type are caught by the compiler. A bad downcast or a `null` only shows up at runtime (see the three kinds of errors in [Java basics](/en/posts/hello-world-va-ba-loai-loi-java)).

:::pitfall[Overloads are resolved in three phases: widening, then boxing, then varargs]{level=mid}
When several overloads match, the compiler searches in order: (1) an exact match or primitive widening (`int` → `long`), (2) boxing/unboxing, (3) varargs. Within a phase it picks the **most specific** method.

```java
static void m(long x)    { }   // m(5) picks this one: widening beats boxing
static void m(Integer x) { }
static void k(Integer x) { }   // k(5) picks this one: boxing beats varargs
static void k(int... x)  { }
static void n(Object o)  { }
static void n(String s)  { }   // n(null) picks String: the most specific
// With both p(String) and p(Integer), p(null) fails: reference to p is ambiguous
```

You can't overload on the return type alone (`int add(int, int)` plus `double add(int, int)` is a duplicate-method error), because `add(1, 2)` gives the compiler no way to choose. Adding an overload to a public API can silently change which method old code calls the next time it's compiled.
:::

:::til[The JIT makes monomorphic virtual calls almost free]{level=senior}
An instance method call compiles to `invokevirtual`. Each class has a **vtable** (virtual method table), and at runtime the JVM looks up the entry for the object's actual class. The JIT goes further: a call site that has only ever seen one class (a monomorphic call site) gets the method inlined, so polymorphism costs almost nothing.
:::
::::
::::deep[Upcasting, downcasting and `instanceof`]
**Key idea:** the **declared type** (left of `=`) decides what you're *allowed to call*, the **runtime type** decides *which version runs*; a wrong downcast throws `ClassCastException`.

```java
class Animal {
    String sound() { return "..."; }
}
class Dog extends Animal {
    @Override String sound() { return "Woof"; }
    void wagTail() { System.out.println("wagging"); }
}
class Cat extends Animal { }

Animal a = new Dog();     // upcast: always safe, no cast needed
a.sound();                // "Woof": the runtime type picks the version
// a.wagTail();           // compile error: the declared type Animal has no wagTail

Dog d = (Dog) a;          // downcast: must be explicit; the compiler takes your word for it
d.wagTail();              // fine, because the object really is a Dog

Animal c = new Cat();
Dog x = (Dog) c;          // compiles, but throws ClassCastException at runtime
```

| Operation | When it's valid |
| --- | --- |
| **Upcast** (child → parent) | Always, which lets a `List<Shape>` hold every shape |
| **Downcast** (parent → child) | Only when the object really is that subclass |

Since **Java 16** (JEP 394), `instanceof` supports pattern matching: test and cast in one step.

```java
if (a instanceof Dog dog) {           // no separate Dog dog = (Dog) a; line
    dog.wagTail();
}
if (!(o instanceof String s)) return; // negated: s is usable from here on
if (o instanceof String s && s.length() > 3) { ... }   // usable right inside the && condition
```

:::tradeoff[Downcasts all over the code mean polymorphism is missing]{level=senior}
A chain of `if (x instanceof A) ... else if (x instanceof B) ...` repeated everywhere means the behavior lives **outside** the types.

- Open set of subclasses: **push the behavior into the type** (`shape.area()`).
- Closed set (`Success | Failure`): **sealed hierarchy + pattern-matching `switch`** (Java 21); the compiler checks exhaustiveness.
- At boundaries (`equals(Object o)`, an `Object` from a library, classifying exceptions) `instanceof` is still fine.
:::
::::

::::deep[Fields aren't polymorphic: a field-hiding example]
- Casting between unrelated branches (`(String) dog`) is rejected by the compiler straight away.
- Casting `null` to any type never fails; you just get `null`. `x instanceof T` returns `false` when `x` is `null`, so no separate null check is needed.
- The pattern variable is in scope only where the condition is definitely true.
- Add a subclass and you must hunt down every `instanceof` chain.
- Sealed + `switch` fits when the logic belongs to the caller (mapping to an HTTP response or a DTO); adding a subclass breaks every incomplete `switch` at compile time. Miss one `instanceof` chain and it silently does the wrong thing.

:::pitfall[Fields aren't polymorphic: field access uses the declared type]{level=mid}
Only instance methods are picked by the runtime type; **fields** are picked by the **declared** type. A subclass field with the same name merely **hides** the parent's, and the object ends up with two separate fields.

```java
class Parent { String name = "parent"; String name() { return name; } }
class Child extends Parent {
    String name = "child";                       // hides Parent's field
    @Override String name() { return name; }
}

Parent p = new Child();
p.name;            // "parent": field chosen by the declared type Parent
p.name();          // "child":  method chosen by the runtime type Child
((Child) p).name;  // "child"
```

How to avoid it: keep fields `private`, access them through methods, and never reuse a field name between parent and child.
:::
::::

## 5. Working with AI

**Key idea:** AI tends to reach for `extends` and per-type `if` chains because they fix things right away; you check whether a new type forces edits to old code.

**Delegate to AI:** turning per-type `if`/`switch` chains into an interface and classes, replacing inheritance with composition, generating tests per type, listing every branch on an enum (`grep`).

**Check in AI-written code:**

- [ ] Adding a type only adds files, callers stay unchanged; search the repo for `instanceof` and per-type `switch`.
- [ ] Every `extends` is a true "is-a" and the subclass doesn't narrow what the parent promises (no new exceptions, no rejecting values the parent accepts).
- [ ] Overriding a method the parent calls internally comes with tests for both paths (the `addAll` calls `add` trap).
- [ ] Every override has `@Override`.
- [ ] No setters for state with rules; getters don't hand out internal collections (`List.copyOf`).
- [ ] A new overload doesn't change which method old code calls, especially with `null`, `int`/`Integer` and varargs.
- [ ] A `switch` over a `sealed` type has no `default`, so the compiler complains when a type is added.

**Sample prompt:**

```text
Refactor the fee code below: replace the if/else chain on Tier with a FeePolicy interface
and one record per tier. Don't extend concrete classes. Keep results identical: write a test
comparing the old and new functions for every tier with amounts 0, 1, 199999, 200000, 10000000.
Then list every file that still branches on Tier (grep), including templates and reports.
```

## 6. Exercises for the AI era

**Key idea:** practise spotting inheritance that breaks behavior, places where behavior belongs in the type, and which overload actually runs.

### Exercise 1: Review a class that "only adds a counter"

An AI wrote a set that counts how many elements were ever added, with the PR description "Extends `HashSet` to reuse code, only adds a counter". Find the bug, name a test that proves it, fix it.

```java
class CountingSet<E> extends HashSet<E> {
    private int addCount = 0;

    @Override public boolean add(E e) { addCount++; return super.add(e); }

    @Override public boolean addAll(Collection<? extends E> c) {
        addCount += c.size();
        return super.addAll(c);
    }

    int addCount() { return addCount; }
}
```

::::deep[Solution to Exercise 1]
`HashSet.addAll` (inherited from `AbstractCollection`) calls `add` for each element, and `add` is overridden to count. Test: `addAll(List.of("a", "b", "c"))` then check `addCount() == 3`; it actually returns **6**, while `size()` is still 3. I ran this on JDK 21.

This is the *fragile base class* problem: the subclass depends on the implementation detail "`addAll` calls `add`", which the documentation doesn't promise to keep. Dropping the `addAll` override works today but breaks if a later JDK changes the implementation.

Fix with **composition**: a class that wraps a `Set<E>` (passed to its constructor), implements `Set<E>` or exposes only the methods you need, and delegates every call; counting happens in the wrapper. The wrapper doesn't care what `addAll` calls internally.
::::

### Exercise 2: Choose between two designs

Add a `CORPORATE` tier to transfer fees. An AI offers two designs. (A) A `FeePolicy` interface, each tier carries a policy, callers just call `policy.feeFor(amount)`. (B) A `sealed interface Tier` with `record`s, and `FeeService` uses an exhaustive `switch` with no `default`. Pick one, explain why, and say what would change your choice.

::::deep[Solution to Exercise 2]
Both fix the bug from section 1; they differ in **which axis changes more often**.

- **Pick A** when the fee is the tier's own behavior and the set of tiers can be extended from outside (configuration, plugins, another team). Adding a tier changes no old code. Downside: adding a new *operation* (say, a limit) means editing every policy.
- **Pick B** when you own the set of tiers and it rarely changes, while the logic belongs to the handlers (fees, invoice mapping, reports are separate `switch`es). Adding a tier makes the compiler point at every unhandled `switch`, exactly where the ninth file was missed. Adding an operation is just another `switch`.
- What to avoid is the third option AIs often write: a `switch` with `default`, or an `if`/`else` chain without `sealed`. A new tier still compiles and silently falls into the default branch.
::::

### Exercise 3: Pick from three AI suggestions

You need to remove the **value** 1 from `List<Integer> ids = new ArrayList<>(List.of(1, 5, 7, 1))`. The AI suggests: (a) `ids.remove(1)`; (b) `ids.remove(Integer.valueOf(1))`; (c) `ids.removeIf(id -> id == 1)`. Which list does each produce, and which one fits "remove every blocked id"?

::::deep[Solution to Exercise 3]
Run on JDK 21:

```text
(a) ids.remove(1)                    -> [1, 7, 1]   removes the element at INDEX 1 (the 5)
(b) ids.remove(Integer.valueOf(1))   -> [5, 7, 1]   removes the FIRST occurrence of the value 1
(c) ids.removeIf(id -> id == 1)      -> [5, 7]      removes EVERY value 1
```

(a) is wrong because overloads are chosen at compile time: `remove(int index)` matches the `int` argument exactly and beats `remove(Object o)`, which needs boxing. For "remove every blocked id", pick (c); `id == 1` is safe because `id` is unboxed to `int` before the comparison. Comparing two `Integer`s with each other needs `equals`.
::::

::::deep[Lab 05: the `Person` → `Employee` → `Manager` task]
All solutions were run on JDK 21. Task: three classes in a chain.

- `Person`: a name, an age, a constructor, getters/setters and a method that introduces the person.
- `Employee` extends `Person`: adds an employee id and a salary. Its constructor calls `super(name, age)`. It overrides the introduction to also print the id and salary. Two salary methods: without arguments it returns the salary, with a bonus argument it returns salary plus bonus.
- `Manager` extends `Employee`: adds a department and overrides the introduction while reusing the parent's version.
- `main`: create a 25-year-old manager with id M001, salary 2000, department Sales; call the introduction and both salary methods (bonus 500).
::::

::::deep[Lab 05 solution and a senior's review]
```java
import java.math.BigDecimal;
import java.util.Objects;

public class Lab05 {
    static class Person {
        private final String name;
        private int age;

        Person(String name, int age) {
            this.name = Objects.requireNonNull(name, "name");
            setAge(age);
        }

        public String getName() { return name; }
        public int getAge() { return age; }
        public void setAge(int age) {
            if (age < 0) throw new IllegalArgumentException("age must be >= 0");
            this.age = age;
        }

        public void introduce() {
            System.out.println("Name: " + name);
            System.out.println("Age: " + age);
        }
    }

    static class Employee extends Person {
        private final String employeeId;
        private final BigDecimal salary;

        Employee(String name, int age, String employeeId, BigDecimal salary) {
            super(name, age);                                  // JDK 21: must be the first statement
            this.employeeId = Objects.requireNonNull(employeeId, "employeeId");
            if (salary.signum() < 0) throw new IllegalArgumentException("salary must be >= 0");
            this.salary = salary;
        }

        public String getEmployeeId() { return employeeId; }

        @Override
        public void introduce() {
            super.introduce();                                 // reuse Person's output
            System.out.println("Employee ID: " + employeeId);
            System.out.println("Salary: " + salary);
        }

        public BigDecimal calculateSalary() {                  // overload 1
            return salary;
        }

        public BigDecimal calculateSalary(BigDecimal bonus) {  // overload 2: different parameter list
            if (bonus.signum() < 0) throw new IllegalArgumentException("bonus must be >= 0");
            return calculateSalary().add(bonus);               // call the no-arg version so a subclass override still applies
        }
    }

    static class Manager extends Employee {
        private final String department;

        Manager(String name, int age, String employeeId, BigDecimal salary, String department) {
            super(name, age, employeeId, salary);
            this.department = department;
        }

        @Override
        public void introduce() {
            super.introduce();                                 // Employee.introduce -> Person.introduce
            System.out.println("Department: " + department);
        }
    }

    public static void main(String[] args) {
        Manager m = new Manager("Lan", 25, "M001", new BigDecimal("2000"), "Sales");
        m.introduce();
        System.out.println("Base salary: " + m.calculateSalary());
        System.out.println("Salary with bonus: " + m.calculateSalary(new BigDecimal("500")));

        Person p = m;                                          // upcast
        p.introduce();                                         // still runs Manager's version
    }
}
```

```text
Name: Lan
Age: 25
Employee ID: M001
Salary: 2000
Department: Sales
Base salary: 2000
Salary with bonus: 2500
(p.introduce() prints the same five lines again)
```

What to notice:

- `super(name, age)` must be the first statement (up to Java 24; since Java 25, statements that don't use `this` may come before it). `Person` has no no-arg constructor, so leaving this line out is a compile error (the compiler only inserts an implicit no-arg `super()`).
- `super.introduce()` forms a chain `Manager` → `Employee` → `Person`: each level prints only its own part, with no copied code.
- The two `calculateSalary` methods are **overloads** (different parameters, chosen at compile time). `introduce` is an **override** (chosen at runtime), so `Person p = m; p.introduce()` still prints the department.
- `calculateSalary(bonus)` calls `calculateSalary()` instead of reading the `salary` field directly. If a subclass overrides the base calculation (say a manager gets 110%), the bonus version stays correct automatically.

A senior reviewer's notes:

- `Person → Employee → Manager` is the textbook example and often wrong in real life. "Manager" is a **role** that can change (promotions), not a fixed type. Java can't change the class of a live object, so a promotion means creating a new object and losing its identity.
- A sturdier design gives `Employee` a `Position` or `Role` field (composition).
- `introduce()` prints straight to the console, mixing logic with presentation; returning a `String` or overriding `toString()` makes it testable.
- Salaries are `BigDecimal`, and a negative bonus is rejected.
::::

::::deep[References]
Checked November 2026.

- [JEP 394: Pattern Matching for instanceof](https://openjdk.org/jeps/394) (JDK 16).
- [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441) (JDK 21).
- [JEP 513: Flexible Constructor Bodies](https://openjdk.org/jeps/513) (JDK 25): statements before `super(...)` may not use `this`, except to assign the class's own fields.
- [JLS §15.12.2: compile-time method selection](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.12.2) (three phases: no boxing or varargs, then boxing, then varargs).
- [JLS §8.4.8: inheritance, overriding and hiding](https://docs.oracle.com/javase/specs/jls/se25/html/jls-8.html#jls-8.4.8).
::::

## Remember

- [ ] Spot behavior that lives outside the type (an `if` chain per type repeated across files) and move it into the type with polymorphism.
- [ ] Why to prefer composition, with the `InstrumentedSet` and `Stack extends Vector` examples.
- [ ] Why `Square extends Rectangle` breaks Liskov, and when it's acceptable.
- [ ] Overloading vs overriding: when each is chosen and by which type; the widening → boxing → varargs order and the `list.remove(1)` trap.
- [ ] Static members and fields are only hidden, not polymorphic; when a downcast is safe.
- [ ] Choose between an open interface and `sealed` + `switch` by which axis changes more often.
- [ ] Review AI-written hierarchies: does a new type force edits to old code, can the subclass stand in for the parent.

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
