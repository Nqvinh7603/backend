---
title: "Object-oriented programming: UML class diagrams and the six class relationships"
description: "Reading and drawing UML class diagrams, and the six relationships between classes (inheritance, realization, composition, aggregation, association, dependency) and how they look in code."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [uml-class-diagram, composition, aggregation, dependency, generalization]
---

> **Object-oriented programming** series: [1. Classes, objects, access modifiers](/en/posts/lap-trinh-huong-doi-tuong) · [2. Immutability, equals/hashCode, final](/en/posts/bat-bien-equals-hashcode-va-final) · [3. Inheritance, encapsulation, polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract classes and interfaces](/en/posts/abstract-class-va-interface) · **5. UML, class relationships** · [6. Wrappers, BigDecimal, String](/en/posts/wrapper-bigdecimal-va-string)

Knowing the syntax of [classes and objects](/en/posts/lap-trinh-huong-doi-tuong), [immutability and `equals`/`hashCode`](/en/posts/bat-bien-equals-hashcode-va-final), [inheritance](/en/posts/ke-thua-dong-goi-va-da-hinh) and [interfaces](/en/posts/abstract-class-va-interface) isn't enough: with a few dozen classes, the hard question is **how they relate** (who holds whom, who creates whom, does deleting one take another with it). This post teaches you to read and draw UML class diagrams, recognize the six class relationships and write them in code. The "foundation" classes (wrappers, `BigInteger`/`BigDecimal`, `String`, `StringBuilder`) are in [part 6](/en/posts/wrapper-bigdecimal-va-string).

:::summary
- Class diagram: a three-compartment box (name, attributes, methods); `+` public, `-` private, `#` protected, `~` package-private, underlined = static.
- Six relationships, tightest to loosest: inheritance ≈ realization > composition > aggregation > association > dependency.
- Composition (filled diamond): the whole **creates** its parts and they die with it. Aggregation (hollow diamond): parts are created elsewhere, passed in, and live on their own.
- Tell them apart by asking **who calls `new` and who owns the lifecycle**; the answer decides your database cascades.
- Association = a long-lived reference (a field). Dependency = temporary use (parameter, local variable, static call).
- #1 trap: a class with a public setter that takes its part from outside is aggregation, not composition.

**Picture it:** composition is the rooms of a house (demolish the house and the rooms are gone); aggregation is the furniture (move out and you take it with you).
:::

::::sheet
### Reading a class diagram
Each class is a **three-compartment box**: name, attributes, methods. The diagram exists to **communicate** a design, so draw only the classes that matter for the point.

| Symbol | Meaning |
| --- | --- |
| `+` / `-` | public / private |
| `#` / `~` | protected / package-private |
| Underlined | `static` member |
| `/` | Derived attribute, not stored |

### Six relationships, tight to loose
Each relationship is spotted by **one question** and has its own code shape. The lower you go, the less the two classes are bound.

```mermaid
flowchart TD
  A["Inheritance: A is a B, extends"] --> B["Realization: implements an interface"]
  B --> C["Composition: filled diamond, live and die together"]
  C --> D["Aggregation: hollow diamond, independent parts"]
  D --> E["Association: a field, long-term link"]
  E --> F["Dependency: temporary use, dashed"]
```

### Composition: live together, die together
The whole **creates** its parts and never shares them. Delete an `Order` and its `OrderLine`s go too; a line can't belong to two orders.

```java
public class Order {
  private final List<OrderLine> lines =
      new ArrayList<>();
  public void addItem(String sku, int qty,
      BigDecimal price) {
    lines.add(new OrderLine(sku, qty, price));
  }
  public List<OrderLine> lines() {
    return List.copyOf(lines); }
}
```

### Composition or aggregation
Ask: **who calls `new`, and who owns the life cycle?** The answer decides cascade deletes in the database.

- Composition: the whole calls `new`, exposes no setter
- Aggregation: parts made outside and passed in (`Team`, `Player`)
- A public `setHead(Head)` means aggregation
- JPA: composition is `cascade = ALL, orphanRemoval = true`

### Association and dependency
**Association** means holding a long-term reference (a field). **Dependency** means temporary use: a parameter, a local, a static call. A depends on B when a change in B can force A to change.

```java
class Driver {
  private Car car;            // association
}
class ReportService {
  byte[] export(Report r,
      PdfRenderer renderer) { // dependency
    return renderer.render(r);
  }
}
```

### Composition over inheritance
Wrap an object and delegate to it instead of extending a concrete class. It is the basis of **Decorator, Strategy and Adapter**.

| | Inheritance | Composition |
| --- | --- | --- |
| Depends on | Parent's implementation details | The interface's public API |
| Change behaviour at runtime | No | Pass another object |
| Exposes parent methods | Yes | No |

### Remember
- Inheritance arrow: solid line, hollow triangle at the parent.
- Realization: dashed line, hollow triangle at the interface.
- Make associations bidirectional only when truly needed.
- Use association while analysing; make it precise when designing.
### Interview points
- Composition vs aggregation? → Composition creates its parts, which die with it; aggregation receives them.
- `Car` has a public `setEngine`? → Aggregation: the part is made outside, swappable.
- Association vs dependency? → Association is a field; dependency is a parameter or local.
### Common mistakes
- Saying composition "initialises in the part class"; it's the whole class.
- Needless bidirectional associations: JSON loops, N+1 queries.
- Drawing 60-class diagrams nobody can read.
::::

## 1. UML class diagrams

**Key idea:** a UML class diagram draws each class as a three-compartment box (name, attributes, methods) with visibility symbols. It exists to **communicate** a design, not to generate code.

**UML** (Unified Modeling Language) is the standard modeling language that lets a team look at the same design before coding. The class diagram is the UML diagram backend engineers use most: in design docs and in object-oriented (low-level) design interviews.

```mermaid
classDiagram
  class BankAccount {
    -String number
    -BigDecimal balance
    #String ownerName
    ~int branchCode
    +int MAX_DAILY_WITHDRAWALS$
    /BigDecimal availableBalance
    +BankAccount(String number, String ownerName)
    +deposit(BigDecimal amount) void
    +withdraw(BigDecimal amount) void
    +balance() BigDecimal
    +generateNumber()$ String
  }
```

| Notation | Meaning |
| --- | --- |
| `+` | public |
| `-` | private |
| `#` | protected |
| `~` | default (package-private) |
| underlined (Mermaid uses `$`) | `static` member |
| italic (Mermaid uses `*`) | abstract method |
| `/` | **derived** attribute: computed from other values, not stored (e.g. `availableBalance = balance − holds`) |
| `«interface»`, `«abstract»`, `«enum»` | stereotype (a kind label), written above the name |

- Syntax: `visibility name : Type` for attributes, `visibility name(param : Type) : ReturnType` for methods. Mermaid puts the type before the name (Java-style); both styles are widely understood.
- Draw only the classes and relationships that matter for your point. Nobody reads a 60-class diagram.

## 2. Six relationships between classes

**Key idea:** there are six relationships, from tightest to loosest: inheritance ≈ realization > composition > aggregation > association > dependency. Each is spotted by one question and has its own shape in code.

```mermaid
classDiagram
  direction LR
  Animal <|-- Dog : inheritance
  Comparable <|.. Money : realization
  Order *-- OrderLine : composition
  Team o-- Player : aggregation
  Driver --> Car : association
  ReportService ..> PdfRenderer : dependency
```

| Relationship | UML notation | Question that identifies it | In code |
| --- | --- | --- | --- |
| Inheritance (generalization) | solid line, hollow triangle pointing at the parent | "Is A **a kind of** B?" | `class A extends B` |
| Realization | dashed line, hollow triangle pointing at the interface | "Does A **promise to do** what B describes?" | `class A implements B` |
| Composition | **filled** diamond on the whole's side | "**Can't** the part live without the whole?" | The whole creates and owns the part |
| Aggregation | **hollow** diamond on the whole's side | "A has-a, but the part **lives independently**?" | The part is created elsewhere and passed in |
| Association | solid line (optionally with an arrow for direction) | "Does A **know about** B long-term, ownership unclear?" | A reference field |
| Dependency | dashed arrow | "Does A only **use** B temporarily?" | Parameter, local variable, static call |

### 2.1. Inheritance

A `Dog` is an `Animal`; a `SavingsAccount` is a `BankAccount`: the subclass gets the parent's attributes and methods (see [part 3](/en/posts/ke-thua-dong-goi-va-da-hinh)).

```java
abstract class BankAccount {
    protected BigDecimal balance = BigDecimal.ZERO;
    abstract BigDecimal monthlyFee();
}

class SavingsAccount extends BankAccount {
    @Override BigDecimal monthlyFee() { return BigDecimal.ZERO; }
}
```

::::deep[Drawing several subclasses: separate target and shared target]
When several subclasses extend the same parent (say `Shape` with `Polygon`, `Ellipse` and `Spline`), UML lets you draw it two ways:

- *Separate target*: one arrow per subclass, each with its own triangle touching the parent.
- *Shared target*: the lines merge into one tree that meets the parent at **one** shared triangle.

Both mean the same thing; the shared style is tidier with many subclasses.
::::

### 2.2. Realization

The relationship between an interface and a class that implements it.

```java
interface Notifier { void send(String to, String message); }

class EmailNotifier implements Notifier {
    @Override public void send(String to, String message) { /* talk to SMTP */ }
}
```

The slides (`Vehicle` implemented by `Car` and `Ship`) write the attribute as `+ $name`, which is PHP variable syntax. In UML for Java, write `+name: String`.

### 2.3. Composition: "live together, die together"

The whole **owns** the part: the part is created inside the whole, isn't shared, and is meaningless without it. Example: `Order` and `OrderLine`. Delete the order and its lines go too; a line can't belong to two orders.

```java
public class Order {
    private final List<OrderLine> lines = new ArrayList<>();   // created and managed by Order

    public void addItem(String sku, int qty, BigDecimal unitPrice) {
        lines.add(new OrderLine(sku, qty, unitPrice));          // the part is created INSIDE the whole
    }

    public List<OrderLine> lines() { return List.copyOf(lines); }   // never expose the internal list

    public BigDecimal total() {
        return lines.stream().map(OrderLine::subtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}

record OrderLine(String sku, int qty, BigDecimal unitPrice) {
    BigDecimal subtotal() { return unitPrice.multiply(BigDecimal.valueOf(qty)); }
}
```

:::pitfall[In a composition, the whole creates its parts, not the part class]{level=mid}
**The slides get this backwards:** they say the attributes "must be initialized inside the *part* class". It should be inside the **whole**: the whole creates the part (`lines.add(new OrderLine(...))` inside `Order`) and controls its lifecycle.
:::

In JPA, composition maps to `@OneToMany(cascade = ALL, orphanRemoval = true)` or `@Embedded`. In Domain-Driven Design (DDD), it's an **aggregate**: `Order` is the aggregate root (the only door for changes), and every change to an `OrderLine` goes through `Order` so the invariants (rules that must always hold, e.g. the total never exceeds a credit limit) stay true.

::::deep[The slides' Human/Head/Body example: setters mean aggregation]
:::pitfall[A class whose setters take its parts from outside is aggregation, not composition]{level=mid}
The slides' composition example is a `Human` made of a `Head` and a `Body`, yet `Human` has public `setHead(Head)` and `setBody(Body)`. The parts are created **outside** and plugged in, so they can be shared or swapped: that's aggregation. A real composition has the whole create its parts and expose no setters:

```java
public final class Human {
    private final Head head;
    private final Body body;

    public Human(String name) {
        this.head = new Head(name);   // the parts are born with the whole
        this.body = new Body();
    }
    // no setHead/setBody; if callers need to read them, return copies or immutable values
}
```
:::
::::

### 2.4. Aggregation: "together, but independent"

The whole contains the part but **doesn't own its lifecycle**: the part is created outside, passed in, and may belong to several wholes. Example: `Team` and `Player`. When a team disbands, its players still exist and can join another team.

```java
public class Team {
    private final String name;
    private final List<Player> players = new ArrayList<>();

    public Team(String name) { this.name = name; }

    public void add(Player player) {                // the part is created OUTSIDE and passed in
        players.add(Objects.requireNonNull(player));
    }
}

Player messi = new Player("Messi");
Team miami = new Team("Inter Miami");
miami.add(messi);   // messi lives independently of miami
```

:::tradeoff[Aggregation vs association: decide by who owns the lifecycle]{level=mid}
Aggregation: the whole holds the part but the part lives independently. Association: two classes just know each other long-term. The line is blurry, and many people draw them the same way. What matters is not the symbol but **who is responsible for creating and destroying the object**: that decides your database cascades and how you write the code.
:::

### 2.5. Association

Two classes **know about each other** long-term (usually through a field), without saying anything about ownership. A `Driver` references the `Car` they drive; a `Student` is associated with a `Course`. Associations have a **direction** (one-way or two-way) and a **multiplicity** (how many objects on each side): `1`, `0..1`, `*`, `1..*`.

```mermaid
classDiagram
  Student "*" -- "*" Course : enrolls in
  Customer "1" --> "0..*" Order : places
```

The slides advise (rightly) using association **during analysis**, while the nature of a relationship is unclear, and pinning it down as composition, aggregation or plain dependency once you design.

:::pitfall[Bidirectional associations cause sync bugs, JSON recursion and N+1 queries]{level=mid}
Bidirectional associations (`Customer.orders` plus `Order.customer`) cost effort to keep in sync, can cause infinite recursion when serialized to JSON, and invite N+1 queries in JPA. Keep them one-way unless you really need both.
:::

### 2.6. Dependency

A **uses** B temporarily: B is a parameter, a local variable, a return type, or the target of a static call. A doesn't hold on to B.

```java
public class ReportService {
    public byte[] export(Report report, PdfRenderer renderer) {   // PdfRenderer is just a parameter
        return renderer.render(report);
    }
}
```

:::pitfall[A depends on B when a change in B can force A to change]{level=mid}
The slides have two slips: the section is titled "*association* (dependencies)" when it's about dependency, and it says "if changing class A affects class B, then A depends on B", which is backwards. Correctly: **A depends on B when a change in B may force A to change.** The dashed arrow points from A (the user) to B (the thing being used).
:::

Spring constructor injection turns a dependency into a field (formally an association), but the field's type is an **interface**: that's the Dependency Inversion Principle, both sides depend on an abstraction (see [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection)). Applied to a whole codebase (repository interface in the domain, JPA implementation at the edge), it is hexagonal and clean architecture; see [Codebase architecture](/en/posts/kien-truc-layered-hexagonal-clean).

### Composition over inheritance, concretely

:::tradeoff[Composition over inheritance]{level=mid}
```java
// Inheritance: InstrumentedList is chained to ArrayList's implementation details
class InstrumentedList<E> extends ArrayList<E> { ... }

// Composition: wraps any List and depends only on the interface's public API
final class CountingList<E> {
    private final List<E> delegate;
    private int added;
    CountingList(List<E> delegate) { this.delegate = delegate; }
    void add(E e) { delegate.add(e); added++; }
    int added() { return added; }
}
```

Composition lets you change behavior at runtime (pass in a different `List`), is easier to test, and doesn't drag in unwanted parent methods. It's the basis of Decorator, Strategy and Adapter.
:::

A bigger example on business code: [Template Method or composition](/en/posts/template-method-va-composition) refactors a booking flow from v0 to v2 with Template Method (inheritance), then rewrites it with composition (a list of rules and listeners assembled per type). Inheritance breaks once variants need to **combine** ("apartment + business guest + long stay"), since each subclass has only one parent; add traps like overriding a step and forgetting `super`, or calling an overridable method from a constructor.

## Exercises

All solutions were run on JDK 21.

### 1. Draw a UML class diagram for the fraction class from the previous session

The `Fraction` class (full solution in [part 2](/en/posts/bat-bien-equals-hashcode-va-final)) has a private numerator and denominator, a constructor, a reduce method, a string conversion, and four operations that return new fractions.

::::deep[Solution 1: the Fraction diagram and how to read it]
```mermaid
classDiagram
  class Fraction {
    <<final>>
    -long numerator
    -long denominator
    +Fraction(long numerator, long denominator)
    +reduce() Fraction
    +add(Fraction other) Fraction
    +subtract(Fraction other) Fraction
    +multiply(Fraction other) Fraction
    +divide(Fraction other) Fraction
    +toString() String
    +equals(Object o) boolean
    +hashCode() int
    -gcd(long a, long b)$ long
  }
  class Object
  Object <|-- Fraction
  Fraction ..> ArithmeticException : throws when denominator = 0
```

- Both fields are `-` (private) to protect the non-zero-denominator invariant.
- `gcd` is `private static` (marked `$`, underlined in standard UML) because it doesn't depend on object state.
- The operations take and return a `Fraction` because the class is immutable.
- `toString`, `equals` and `hashCode` override `Object`'s methods.
- `Fraction` depends on `ArithmeticException` (dashed arrow), since it only uses it temporarily when throwing.
::::

### 2. Write code that demonstrates the class-diagram relationships

Write a small e-commerce example that covers all six relationships.

::::deep[Solution 2: an e-commerce example with all six relationships]
```java
// Realization
interface PaymentMethod { boolean pay(BigDecimal amount); }
class CardPayment implements PaymentMethod {
    @Override public boolean pay(BigDecimal amount) { return amount.signum() > 0; }
}

// Inheritance
abstract class User {
    protected final String id;
    User(String id) { this.id = id; }
}
class Customer extends User {
    private final List<Order> orders = new ArrayList<>();          // Association: 1 - * with Order
    Customer(String id) { super(id); }
    Order placeOrder() { Order o = new Order(this); orders.add(o); return o; }
}

// Composition: Order creates and owns its OrderLines
class Order {
    private final Customer customer;                                // association back to Customer
    private final List<OrderLine> lines = new ArrayList<>();
    Order(Customer customer) { this.customer = customer; }
    void addLine(Product product, int qty) { lines.add(new OrderLine(product, qty)); }
    BigDecimal total() {
        return lines.stream().map(OrderLine::subtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
    // Dependency: PaymentMethod is just a parameter
    boolean checkout(PaymentMethod method) { return method.pay(total()); }
}

record OrderLine(Product product, int qty) {
    BigDecimal subtotal() { return product.price().multiply(BigDecimal.valueOf(qty)); }
}

// Aggregation: Products exist independently; a Category just groups them
record Product(String sku, BigDecimal price) { }
class Category {
    private final List<Product> products = new ArrayList<>();
    void add(Product p) { products.add(p); }                        // the Product was created elsewhere
}

// Try it out
Product book = new Product("BOOK-1", new BigDecimal("120000"));
Category books = new Category();
books.add(book);
Customer c = new Customer("C1");
Order order = c.placeOrder();
order.addLine(book, 2);
System.out.println(order.total() + " " + order.checkout(new CardPayment()));   // 240000 true
```

Delete the `Order` and its `OrderLine`s go with it (composition). Delete the `Category` and the `Product`s remain (aggregation). `Order` uses `PaymentMethod` only during `checkout` (dependency).
::::

## Remember

- Can you read a class box: `+ - # ~`, underline, italics, `/`?
- Can you list the six relationships in coupling order, with the UML notation and code shape of each?
- Can you explain where composition differs from aggregation in code (who calls `new`) and in the database (cascade, orphan removal)?
- Do you know why a setter that takes the part from outside rules out composition?
- Can you state the direction of a dependency correctly: A depends on B when a change in B can force A to change?

## Interview questions

### Junior

:::interview[What do +, -, # and ~ mean in a UML class diagram?]{level=junior}
**Public, private, protected and package-private, respectively.**

Static members are underlined, abstract methods are italic, and `/` marks a derived attribute (computed from other data).
:::

:::interview[How are inheritance and interface realization drawn differently in UML?]{level=junior}
**Both use a hollow triangle; inheritance is a solid line, realization a dashed one.**

Inheritance (generalization) goes from the subclass to the parent; realization goes from the class to the interface. With several subclasses you can draw one arrow each or merge them into one shared triangle at the parent; both mean the same thing.
:::

### Mid

:::interview[How do composition and aggregation differ, and how does that show up in code?]{level=mid}
**Composition: the whole creates and owns the part, which dies with it. Aggregation: the part is created elsewhere, passed in, and lives independently.**

Examples: `Order` and `OrderLine` (composition), `Team` and `Player` (aggregation, can be shared). In code, the difference is who calls `new` and who owns the lifecycle. In the database, it shows up as cascade deletes and orphan removal.
:::

:::interview[How do association and dependency differ when you look at the code?]{level=mid}
**Association holds a long-lived reference (a field); dependency only uses B temporarily (parameter, local variable, return type, static call).**

Examples: `Driver` has a `Car` field; `ReportService.export(report, renderer)` only receives the renderer as a parameter. Direction: A depends on B when a change in B can force A to change, and the dashed arrow goes from A to B.
:::

:::interview[`Car` has a public `setEngine(Engine)`. Is `Car`–`Engine` a composition?]{level=mid}
**Not really: if the engine is created elsewhere, plugged in, and can be swapped or shared, `Car` doesn't control its lifecycle, so it's aggregation.**

For composition, `Car` must create its own `Engine` (in its constructor or its own factory), expose no setter that takes an engine from outside, and the engine goes away with the car. In persistence, that maps to cascades and orphan removal.
:::

### Senior

:::interview[How do you decide between composition and aggregation, and how does that affect persistence design?]{level=senior}
**By lifecycle and the consistency boundary: a part that only makes sense inside the whole is composition (a DDD aggregate); a part that lives independently is referenced by ID.**

- Composition: invariants are checked together; saved and deleted together, cascaded, modified only through the aggregate root, within one transaction.
- Independent part referenced from many places: hold its ID instead of the object, and don't cascade, so aggregates stay small and you don't lock too many rows.
:::

:::interview[Outside interviews, when do you draw a UML class diagram, and how detailed do you make it?]{level=senior}
**When designing a new module with many interacting classes or reviewing a large change, and only the parts that matter for the decision at hand.**

- Example modules: a domain model, an aggregate, a set of strategies. Leave out getters, setters and minor fields.
- Keep diagrams as code (Mermaid, PlantUML) in the repo so they're reviewed with the code; a diagram that has drifted from the code is worse than none.
- At the system level (services, databases, queues), use an architecture diagram such as C4 rather than a class diagram.
:::

## Useful phrases for interviews

- "Let me **sketch a quick class diagram** first, so we agree on the relationships before we write code."
- "This is **composition**: the order **owns the lifecycle** of its lines, so they're saved and deleted together."
- "Here it's only **aggregation**; products **exist independently**, so I'd reference them by ID and avoid cascading."
- "Strictly speaking, A **depends on** B, because a change in B's API would force A to change."
- "I'd **wrap the collection rather than extend it**; composition keeps us decoupled from the parent's internals."
- "Generalization points **from the subclass to the parent**, and several subclasses can **share one triangle**."
- "If the class exposes a **setter for its part**, it's really aggregation, not composition."
- "At analysis time I'd just draw an **association**; once we design, I **pin it down** as composition, aggregation or a dependency."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words. The slides' reference book is Y. Daniel Liang, *Introduction to Java Programming and Data Structures* (11th edition); many of their diagrams come from it.
