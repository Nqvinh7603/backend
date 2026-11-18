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

The earlier parts covered [classes and objects](/en/posts/lap-trinh-huong-doi-tuong), [immutability and `equals`/`hashCode`](/en/posts/bat-bien-equals-hashcode-va-final), [inheritance and polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh), and [abstract classes and interfaces](/en/posts/abstract-class-va-interface). Knowing the syntax isn't enough, though: once a system has a few dozen classes, the harder question is **how those classes should relate**. Who holds whom, who creates whom, and does deleting one thing take another with it? This part covers drawing and reading designs as UML class diagrams and the six relationships between classes. The "foundation" classes a Java backend uses every day (wrappers, `BigInteger`/`BigDecimal`, `String` and `StringBuilder`) are in [part 6](/en/posts/wrapper-bigdecimal-va-string).

## 1. UML class diagrams

**UML** (Unified Modeling Language) is the standard modeling language that lets a team look at the same design before writing code. Of all UML diagrams, the **class diagram** is the one backend engineers use most. It shows up in design docs and in object-oriented (low-level) design interviews.

Each class is drawn as a box with three compartments: the class name, the attributes, and the methods (including constructors).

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
| `/` | **derived** attribute: computed from other values rather than stored (e.g. `availableBalance = balance − holds`) |
| `«interface»`, `«abstract»`, `«enum»` | stereotype, written above the name |

The line syntax is `visibility name : Type` for attributes and `visibility name(param : Type) : ReturnType` for methods. Mermaid puts the type before the name (Java-style), while standard UML puts it after a colon. Both are widely understood.

A practical tip: diagrams are for **communication**, not code generation. Draw only the classes and relationships that matter for the point you're making. Nobody reads a 60-class diagram.

## 2. Six relationships between classes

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

From strongest to weakest coupling: inheritance ≈ realization > composition > aggregation > association > dependency.

| Relationship | UML notation | Question that identifies it | In code |
| --- | --- | --- | --- |
| Inheritance (generalization) | solid line, hollow triangle pointing at the parent | "Is A **a kind of** B?" | `class A extends B` |
| Realization | dashed line, hollow triangle pointing at the interface | "Does A **promise to do** what B describes?" | `class A implements B` |
| Composition | **filled** diamond on the whole's side | "**Can't** the part live without the whole?" | The whole creates and owns the part |
| Aggregation | **hollow** diamond on the whole's side | "Is it a has-a, but the part **lives independently**?" | The part is created elsewhere and passed in |
| Association | solid line (optionally with an arrow for direction) | "Does A **know about** B long-term, ownership unclear?" | A reference field |
| Dependency | dashed arrow | "Does A only **use** B temporarily?" | Parameter, local variable, static call |

### 2.1. Inheritance

A `Dog` is an `Animal`; a `SavingsAccount` is a `BankAccount`. The subclass gets the parent's attributes and methods (see [part 3](/en/posts/ke-thua-dong-goi-va-da-hinh)).

```java
abstract class BankAccount {
    protected BigDecimal balance = BigDecimal.ZERO;
    abstract BigDecimal monthlyFee();
}

class SavingsAccount extends BankAccount {
    @Override BigDecimal monthlyFee() { return BigDecimal.ZERO; }
}
```

When several subclasses extend the same parent (say `Shape` with `Polygon`, `Ellipse` and `Spline`), UML lets you draw it two ways: one arrow per subclass, each with its own triangle touching the parent (*separate target*), or the lines merged into a single tree that meets the parent at **one** shared triangle (*shared target*). Both mean the same thing; the shared style is tidier when there are many subclasses.

### 2.2. Realization

The relationship between an interface and a class that implements it.

```java
interface Notifier { void send(String to, String message); }

class EmailNotifier implements Notifier {
    @Override public void send(String to, String message) { /* talk to SMTP */ }
}
```

The slide's example (`Vehicle` implemented by `Car` and `Ship`) writes the attribute as `+ $name`, which is PHP variable syntax. In UML for Java, write `+name: String`.

### 2.3. Composition: "live together, die together"

The whole **owns** the part. The part is created inside the whole, isn't shared with other objects, and is meaningless without it. Example: `Order` and `OrderLine`. Delete the order and its lines go too; a line can't belong to two orders.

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
In a composition (e.g. `Order` owns its `OrderLine`s), **the slides get this backwards:** they say the attributes "must be initialized inside the *part* class". It should be inside the **whole**: the whole creates the part (`lines.add(new OrderLine(...))` inside `Order`) and controls its lifecycle.
:::

:::pitfall[A class whose setters take its parts from outside is aggregation, not composition]{level=mid}
The slides' composition example is a `Human` made of a `Head` and a `Body`, yet `Human` has public `setHead(Head)` and `setBody(Body)`. That means the parts are created **outside** and plugged in, and they can be shared or swapped: that's aggregation. A real composition has the whole create its parts and expose no setters:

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

In JPA, composition maps to `@OneToMany(cascade = ALL, orphanRemoval = true)` or `@Embedded`. In Domain-Driven Design, this is an **aggregate**: `Order` is the aggregate root, and every change to an `OrderLine` goes through `Order` so the invariants hold (e.g. the total never exceeds a credit limit).

### 2.4. Aggregation: "together, but independent"

The whole contains the part but **doesn't own its lifecycle**. The part is created outside, passed in, and may belong to several wholes. Example: `Team` and `Player`. When a team disbands, its players still exist and can join another team.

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
Aggregation means the whole holds the part but the part lives independently (a `Team` and its `Player`s); association just means two classes know each other long-term. In practice, the line between aggregation and association is blurry, and many people draw them the same way. What matters is not the symbol but the question **who is responsible for creating and destroying the object**. That decides your database cascades and how you write the code.
:::

### 2.5. Association

Two classes **know about each other** long-term (usually through a field), without saying anything about ownership. A `Driver` references the `Car` they drive; a `Student` is associated with a `Course`. Associations can have a **direction** (one-way or two-way) and a **multiplicity**: `1`, `0..1`, `*`, `1..*`.

```mermaid
classDiagram
  Student "*" -- "*" Course : enrolls in
  Customer "1" --> "0..*" Order : places
```

The slides advise using association **during analysis**, when the nature of a relationship is still unclear, and pinning it down as composition, aggregation or plain dependency once you move to design. That is good advice.

:::pitfall[Bidirectional associations cause sync bugs, JSON recursion and N+1 queries]{level=mid}
A backend-specific note on associations: bidirectional associations (`Customer.orders` plus `Order.customer`) cost effort to keep in sync, can cause infinite recursion when serialized to JSON, and invite N+1 queries in JPA. Keep them one-way unless you really need both directions.
:::

### 2.6. Dependency

A **uses** B temporarily: B is a method parameter, a local variable, a return type, or the target of a static call. A doesn't hold on to B.

```java
public class ReportService {
    public byte[] export(Report report, PdfRenderer renderer) {   // PdfRenderer is just a parameter
        return renderer.render(report);
    }
}
```

:::pitfall[A depends on B when a change in B can force A to change]{level=mid}
Dependency (A only uses B temporarily, as a parameter or local variable) is often explained wrong. The slides have two slips: the section is titled "*association* (dependencies)" when it's really about dependency, and it says "if changing class A affects class B, then A depends on B", which is backwards. Correctly: **A depends on B when a change in B may force A to change.** The dashed arrow points from A (the user) to B (the thing being used).
:::

Tying it to practice: Spring constructor injection turns a dependency into a field (formally an association), but the field's type is an **interface**. That's the Dependency Inversion Principle: both sides depend on an abstraction. More in the [IoC and Dependency Injection post](/en/posts/ioc-va-dependency-injection). Applied to a whole codebase (the repository interface in the domain, the JPA implementation at the edge), the same principle is the core idea of hexagonal and clean architecture; see [Codebase architecture](/en/posts/kien-truc-layered-hexagonal-clean).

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

Composition lets you change behavior at runtime (pass in a different `List`), is easier to test, and doesn't drag in unwanted parent methods. It's the basis of the Decorator, Strategy and Adapter patterns.
:::

A bigger example on real business code: [Template Method or composition](/en/posts/template-method-va-composition) refactors a booking flow from v0 to v2 with Template Method (inheritance), then rewrites the same behaviour with composition (a list of rules and listeners assembled per type). It shows where inheritance starts to break: once variants need to **combine** ("apartment + business guest + long stay"), each subclass can pick only one parent, plus traps such as overriding a step and forgetting to call `super`, or calling an overridable method from a constructor.

## Exercises

All solutions were run on JDK 21.

### 1. Draw a UML class diagram for the fraction class from the previous session

The `Fraction` class (full solution in [part 2](/en/posts/bat-bien-equals-hashcode-va-final)) has a private numerator and denominator, a constructor, a reduce method, a string conversion, and four operations that return new fractions.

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

How to read it: both fields are `-` (private) to protect the non-zero-denominator invariant; `gcd` is `private static` (marked `$`, underlined in standard UML) because it doesn't depend on object state; the operations take and return a `Fraction` because the class is immutable; `toString`, `equals` and `hashCode` override `Object`'s methods; and `Fraction` depends on `ArithmeticException` (dashed arrow), since it only uses it temporarily when throwing.

### 2. Write code that demonstrates the class-diagram relationships

A small e-commerce example that covers all six:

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

## Interview questions

### Junior

:::interview[What do +, -, # and ~ mean in a UML class diagram?]{level=junior}
public, private, protected and package-private, respectively. Static members are underlined, abstract methods are italic, and `/` marks a derived attribute (computed from other data).
:::

:::interview[How are inheritance and interface realization drawn differently in UML?]{level=junior}
Inheritance (generalization): a **solid** line with a hollow triangle, from the subclass to the parent. Realization: a **dashed** line with a hollow triangle, from the class to the interface. With several subclasses you can draw one arrow each or merge them into one shared triangle at the parent; both mean the same thing.
:::

### Mid

:::interview[How do composition and aggregation differ, and how does that show up in code?]{level=mid}
Composition: the whole owns and creates the part, and the part dies with it (`Order` and `OrderLine`). Aggregation: the part is created elsewhere, passed in, lives independently and can be shared (`Team` and `Player`). In code, the difference is who calls `new` and who owns the lifecycle. In the database, it shows up as cascade deletes and orphan removal.
:::

:::interview[How do association and dependency differ when you look at the code?]{level=mid}
Association: A holds a long-lived reference to B, usually a field (`Driver` has a `Car` field). Dependency: A only uses B temporarily, as a parameter, local variable, return type or static call (`ReportService.export(report, renderer)`). Direction: A depends on B when a change in B can force A to change, and the dashed arrow goes from A to B.
:::

:::interview[`Car` has a public `setEngine(Engine)`. Is `Car`–`Engine` a composition?]{level=mid}
Not really. If the engine is created elsewhere, plugged in, and can be swapped or shared, then `Car` doesn't control its lifecycle: that's aggregation. For composition, `Car` must create its own `Engine` (in its constructor or its own factory), expose no setter that takes an engine from outside, and the engine goes away with the car. In persistence, that maps to cascades and orphan removal.
:::

### Senior

:::interview[How do you decide between composition and aggregation, and how does that affect persistence design?]{level=senior}
The criteria are lifecycle and the consistency boundary. If the part only makes sense inside the whole and the invariants must be checked together, it's composition, which is a DDD aggregate: saved and deleted together, cascaded, modified only through the aggregate root, within one transaction. If the part lives independently and is referenced from many places, reference it by ID instead of holding the object, and don't cascade, so aggregates stay small and you don't lock too many rows.
:::

:::interview[Outside interviews, when do you draw a UML class diagram, and how detailed do you make it?]{level=senior}
When designing a new module with many interacting classes (a domain model, an aggregate, a set of strategies), or when reviewing a large change. Draw only the classes and relationships that matter for the decision at hand, and leave out getters, setters and minor fields. Keep diagrams as code (Mermaid, PlantUML) in the repo so they're reviewed with the code and easy to update; a diagram that has drifted from the code is worse than none. At the system level (services, databases, queues), use an architecture diagram such as C4 rather than a class diagram.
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
