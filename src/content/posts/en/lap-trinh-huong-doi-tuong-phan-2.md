---
title: "Object-oriented programming (part 2): class design, UML, wrappers, BigDecimal and String"
description: "Reading and drawing UML class diagrams, the six relationships between classes and how they look in code, wrapper classes, BigInteger/BigDecimal for money, and String versus StringBuilder."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [uml-class-diagram, composition, wrapper-class, bigdecimal, stringbuilder]
---

[Part 1](/en/posts/lap-trinh-huong-doi-tuong) covered classes, objects and the four pillars of OOP. Knowing the syntax isn't enough, though: once a system has a few dozen classes, the harder question is **how those classes should relate**. Who holds whom, who creates whom, and does deleting one thing take another with it? This part covers drawing and reading designs in UML, the six relationships between classes, and a few "foundation" classes a Java backend uses every day: wrappers, `BigDecimal`, `String` and `StringBuilder`.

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

A `Dog` is an `Animal`; a `SavingsAccount` is a `BankAccount`. The subclass gets the parent's attributes and methods (see the inheritance section in [part 1](/en/posts/lap-trinh-huong-doi-tuong)).

```java
abstract class BankAccount {
    protected BigDecimal balance = BigDecimal.ZERO;
    abstract BigDecimal monthlyFee();
}

class SavingsAccount extends BankAccount {
    @Override BigDecimal monthlyFee() { return BigDecimal.ZERO; }
}
```

### 2.2. Realization

The relationship between an interface and a class that implements it.

```java
interface Notifier { void send(String to, String message); }

class EmailNotifier implements Notifier {
    @Override public void send(String to, String message) { /* talk to SMTP */ }
}
```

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

Tying it to practice: Spring constructor injection turns a dependency into a field (formally an association), but the field's type is an **interface**. That's the Dependency Inversion Principle: both sides depend on an abstraction. More in the [IoC and Dependency Injection post](/en/posts/ioc-va-dependency-injection).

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

## 3. Wrapper classes

Primitives aren't objects, so they can't go where objects are required: generics (`List<int>` is illegal), `null` values, utility methods. Each primitive has a matching **wrapper class**:

| Primitive | Wrapper | | Primitive | Wrapper |
| --- | --- | --- | --- | --- |
| `byte` | `Byte` | | `float` | `Float` |
| `short` | `Short` | | `double` | `Double` |
| `int` | `Integer` | | `char` | `Character` |
| `long` | `Long` | | `boolean` | `Boolean` |

- Wrappers are **immutable** and `final`.
- **Autoboxing / unboxing:** the compiler converts `int ↔ Integer` for you. `Integer c = a + b;` works because `a` and `b` are unboxed to `int`, added, and the result is boxed back into an `Integer`.

```java
Integer a = 1, b = 2;
Integer c = a + b;                       // unbox, add, box: Integer.valueOf(a.intValue() + b.intValue())

int parsed = Integer.parseInt("42");     // String -> int
Integer boxed = Integer.valueOf("42");   // String -> Integer (uses the cache)
String bin = Integer.toBinaryString(10); // "1010"
int max = Integer.MAX_VALUE;             // 2147483647
Character.isDigit('7');                  // true
Boolean.parseBoolean("TRUE");            // true (case-insensitive)
Double.compare(0.1 + 0.2, 0.3);          // 1
```

Three production traps:

:::pitfall[Wrapper `==`, `null` unboxing and boxing cost bite in production]{level=mid}
1. **`==` on wrappers (`Integer`, `Long`...):** `Integer.valueOf` caches -128 to 127. `Integer x = 127, y = 127; x == y` is `true`, but with 128 it's `false`. Always use `equals`.
2. **Unboxing `null` throws `NullPointerException`:** `Integer count = map.get("x"); int c = count;` blows up if the key is missing. `Integer` values from JPA or JSON can be `null`.
3. **Cost:** `Long sum = 0L; for (...) sum += i;` creates millions of `Long` objects. In hot loops, use primitives, `IntStream`, or a primitive-collections library.
:::

:::pitfall[`list.remove(1)` on a `List<Integer>` removes by index, not by value]{level=junior}
An overloading trap with autoboxing: with a `List<Integer>`, `list.remove(1)` removes the element **at index** 1, while `list.remove(Integer.valueOf(1))` removes **the value** 1.
:::

## 4. BigInteger and BigDecimal

A `long` tops out around 9.2 × 10¹⁸, and a `double` isn't exact. When you need huge integers or exact decimals, use:

- **`BigInteger`**: integers of arbitrary size (bounded only by memory in theory). Used in cryptography (RSA), large factorials, very large IDs.
- **`BigDecimal`**: exact decimals, made of a `BigInteger` (the unscaled value) and a `scale` (the number of digits after the decimal point). It is **the standard for money**.

Both are immutable, and arithmetic goes through methods (`add`, `subtract`, `multiply`, `divide`, `remainder`/`mod`, `pow`) rather than operators.

```java
BigInteger big = BigInteger.TWO.pow(100);                 // 1267650600228229401496703205376
BigInteger r = new BigInteger("123456789123456789").mod(BigInteger.valueOf(97));

BigDecimal price = new BigDecimal("19.99");               // build from a String
BigDecimal qty = BigDecimal.valueOf(3);
BigDecimal total = price.multiply(qty);                    // 59.97
total = total.add(new BigDecimal("0.03"));                 // 60.00 (reassign: it's immutable)
```

`BigDecimal` pitfalls that come up in senior interviews:

:::pitfall[`BigDecimal`: `double` constructor, `equals` vs `compareTo`, division without a scale]{level=senior}
```java
new BigDecimal(0.1);          // 0.1000000000000000055511151231257827021181583404541015625  (WRONG)
new BigDecimal("0.1");        // 0.1  (correct)
BigDecimal.valueOf(0.1);      // 0.1  (correct: goes through Double.toString)

new BigDecimal("2.0").equals(new BigDecimal("2.00"));          // false: equals compares scale too
new BigDecimal("2.0").compareTo(new BigDecimal("2.00")) == 0;  // true: use compareTo for value equality

BigDecimal.ONE.divide(new BigDecimal("3"));                    // ArithmeticException: non-terminating decimal
BigDecimal.ONE.divide(new BigDecimal("3"), 4, RoundingMode.HALF_UP);   // 0.3333
```

- Always build from a `String` or use `valueOf`; **never use the `double` constructor**.
- Every division needs an explicit scale and `RoundingMode` (or a `MathContext`).
- Compare values with `compareTo`. A consequence: `BigDecimal` keys in a `HashMap`/`HashSet` can surprise you, because `2.0` and `2.00` count as different keys. Normalize with `stripTrailingZeros()` first.
:::

:::tradeoff[Money: `HALF_UP` vs `HALF_EVEN`, `BigDecimal` vs `long` in the smallest unit]{level=senior}
- Money rounding rules come from the business: `HALF_UP` is everyday rounding, while `HALF_EVEN` (banker's rounding) reduces cumulative bias when aggregating many values. The matching database column is something like `NUMERIC(19, 4)`, **never `FLOAT`**.
- Storing money as `BigDecimal` is exact but slower and verbose. An alternative is storing it as a `long` in the smallest unit (cents, đồng): faster, but you handle rounding and currency yourself.
:::

## 5. String, StringBuilder (and StringBuffer)

**`String` is immutable.** Every method that "modifies" a string (`concat`, `replace`, `toUpperCase`, `substring`...) returns a **new string** and leaves the original untouched. The reasons behind that design:

- **The string pool:** identical literals share a single object to save memory, which is only safe if strings can't change.
- **Security:** file paths, URLs and class names can't be altered after they've been passed around.
- **Thread safety** and a **cached hash**, which make strings excellent `HashMap` keys.

```java
String s1 = "hi";
String s2 = "hi";                 // same pooled object as s1
String s3 = new String("hi");     // a new object on the heap
s1 == s2;          // true
s1 == s3;          // false
s1.equals(s3);     // true: always compare strings with equals
s1 == s3.intern(); // true: intern() returns the pooled copy
```

**`StringBuilder`** is a **mutable** string: `append`, `insert`, `delete`, `reverse` and `setCharAt` modify an internal character array in place, which grows automatically.

```java
StringBuilder sb = new StringBuilder("abc");
sb.reverse().insert(0, '>').append(42);   // ">cba42": methods return the same sb, so calls chain
String result = sb.toString();
```

:::tradeoff[`String` vs `StringBuilder` vs `StringBuffer`]{level=mid}
| | `String` | `StringBuilder` | `StringBuffer` |
| --- | --- | --- | --- |
| Mutable | No | Yes | Yes |
| Thread-safe | Yes (immutable) | No | Yes (`synchronized` methods) |
| Use it for | Almost everything | Building strings in loops | Legacy code; rarely needed |

**When do you need `StringBuilder`?** Concatenating with `+` in a single expression is fine; the compiler already optimizes it (since Java 9 via `invokedynamic` and `StringConcatFactory`). Concatenating **in a loop**, however, creates a new `String` and copies all the old content on every iteration, which is O(n²):

```java
String csv = "";
for (String id : ids) csv += id + ",";         // O(n²): n intermediate strings

StringBuilder sb = new StringBuilder(ids.size() * 8);
for (String id : ids) sb.append(id).append(','); // O(n)

String joined = String.join(",", ids);           // the cleanest option for this case
```
:::

:::til[Compact strings (Java 9) and a heap-resident string pool]{level=mid}
A few `String` internals: since Java 9, *compact strings* store Latin-1-only strings with one byte per character instead of two, which noticeably shrinks the heap. The string pool lives on the heap (since Java 7), so it's garbage-collected like everything else. Methods worth knowing: `isBlank`, `strip`, `repeat`, `lines` (Java 11), text blocks `"""` (Java 15), and `formatted` (Java 15).
:::

## Exercises

All solutions were run on JDK 21.

### 1. Draw a UML class diagram for the fraction class from the previous session

The `Fraction` class (full solution in [part 1](/en/posts/lap-trinh-huong-doi-tuong)) has a private numerator and denominator, a constructor, a reduce method, a string conversion, and four operations that return new fractions.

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

### 3. Write code using methods of the wrapper, String, StringBuilder, BigInteger and BigDecimal classes

```java
// Wrappers
int n = Integer.parseInt("2024");
Integer cached1 = 100, cached2 = 100;
System.out.println(cached1 == cached2);                    // true (within the cache)
System.out.println(Integer.valueOf(1000).equals(1000));    // true
System.out.println(Integer.toHexString(255) + " " + Long.MAX_VALUE + " " + Character.toUpperCase('a'));
System.out.println(Integer.compare(3, 7) + " " + Integer.sum(3, 7) + " " + Integer.bitCount(7));

// String
String s = "  Backend Java  ";
System.out.println(s.strip().toLowerCase().replace("java", "Spring"));   // "backend Spring"
System.out.println("a,b,,c".split(",").length);           // 4
System.out.println("ha".repeat(3) + " " + "abc".contains("b") + " " + "abc".indexOf('c'));
System.out.println(String.join("-", List.of("2026", "11", "17")));       // 2026-11-17
System.out.println("Hi %s, you are %d".formatted("Vinh", 28));

// StringBuilder
StringBuilder sb = new StringBuilder();
for (int i = 1; i <= 5; i++) sb.append(i).append(i < 5 ? "," : "");
sb.insert(0, '[').append(']');
System.out.println(sb + " " + sb.length() + " " + sb.reverse());         // [1,2,3,4,5] 11 ]5,4,3,2,1[

// BigInteger: 30! is far beyond long
BigInteger fact = BigInteger.ONE;
for (int i = 2; i <= 30; i++) fact = fact.multiply(BigInteger.valueOf(i));
System.out.println(fact + " " + fact.bitLength() + " bits " + BigInteger.valueOf(97).isProbablePrime(20));

// BigDecimal: money math
BigDecimal price = new BigDecimal("199000");
BigDecimal vat = price.multiply(new BigDecimal("0.08")).setScale(0, RoundingMode.HALF_UP);
BigDecimal perPerson = price.add(vat).divide(BigDecimal.valueOf(3), 0, RoundingMode.HALF_EVEN);
System.out.println(vat + " " + price.add(vat) + " " + perPerson);        // 15920 214920 71640
System.out.println(new BigDecimal("1.10").stripTrailingZeros().toPlainString());   // 1.1
```

## Interview questions

### Junior

:::interview[What do +, -, # and ~ mean in a UML class diagram?]{level=junior}
public, private, protected and package-private, respectively. Static members are underlined, abstract methods are italic, and `/` marks a derived attribute (computed from other data).
:::

:::interview[What is a wrapper class? What is autoboxing?]{level=junior}
A wrapper is a class that wraps a primitive (`Integer` wraps `int`...) so it can be used where an object is required, such as generics or `null` values. Autoboxing/unboxing is the compiler converting between primitives and wrappers automatically, using `valueOf()` and `intValue()` behind the scenes.
:::

:::interview[Why is String immutable?]{level=junior}
So strings can be shared safely in the string pool, so sensitive parameters (paths, URLs, class names) can't be tampered with, for thread safety, and so the hash can be cached, which makes strings great `HashMap` keys.
:::

### Mid

:::interview[How do composition and aggregation differ, and how does that show up in code?]{level=mid}
Composition: the whole owns and creates the part, and the part dies with it (`Order` and `OrderLine`). Aggregation: the part is created elsewhere, passed in, lives independently and can be shared (`Team` and `Player`). In code, the difference is who calls `new` and who owns the lifecycle. In the database, it shows up as cascade deletes and orphan removal.
:::

:::interview[String vs StringBuilder vs StringBuffer: when do you use each?]{level=mid}
`String` is immutable. `StringBuilder` is mutable, not thread-safe, and fast. `StringBuffer` is mutable and thread-safe via `synchronized`, so it's slower and rarely needed. Use `StringBuilder` (or `String.join`, `Collectors.joining`) when building strings in loops, and plain `+` for one-off expressions, which the compiler already optimizes.
:::

:::interview[What does `Integer a = 1000, b = 1000; a == b` return? What about `int c = mapOfInteger.get("missing");`?]{level=mid}
The first is `false`, because 1000 is outside the -128..127 cache, so they're different objects. The second throws a `NullPointerException` from unboxing `null`.
:::

:::interview[Why not use `double` for money, and how do you use `BigDecimal` correctly?]{level=mid}
`double` is binary and can't represent 0.1 exactly, so errors accumulate. With `BigDecimal`: build from a `String` or `valueOf`, give every division an explicit scale and `RoundingMode`, compare with `compareTo` (because `equals` also compares scale), agree on rounding rules with the business, and use `NUMERIC`/`DECIMAL` columns in the database.
:::

### Senior

:::interview[How do you decide between composition and aggregation, and how does that affect persistence design?]{level=senior}
The criteria are lifecycle and the consistency boundary. If the part only makes sense inside the whole and the invariants must be checked together, it's composition, which is a DDD aggregate: saved and deleted together, cascaded, modified only through the aggregate root, within one transaction. If the part lives independently and is referenced from many places, reference it by ID instead of holding the object, and don't cascade, so aggregates stay small and you don't lock too many rows.
:::

:::interview[What goes wrong when you use `BigDecimal` as a HashMap or HashSet key?]{level=senior}
`equals`/`hashCode` include the scale, so `2.0` and `2.00` are different keys, yet `compareTo` treats them as equal. A `TreeMap` uses `compareTo` and merges them; a `HashMap` doesn't. Normalize with `stripTrailingZeros()` or a fixed `setScale` before using values as keys, or use a `TreeMap`.
:::

:::interview[You're building a CSV export with several million rows. What do you watch out for in terms of performance and memory?]{level=senior}
No `+=` in loops (O(n²)). Even a single `StringBuilder` for the whole file can hold hundreds of MB on the heap. Stream rows straight to a `BufferedWriter` or the response output stream one line at a time, pre-size each row's `StringBuilder`, escape CSV special characters, and specify UTF-8. Over HTTP, use a streaming response so you neither pin memory nor hit timeouts.
:::

## Useful phrases for interviews

- "Let me **sketch a quick class diagram** first, so we agree on the relationships before we write code."
- "This is **composition**: the order **owns the lifecycle** of its lines, so they're saved and deleted together."
- "Here it's only **aggregation**; products **exist independently**, so I'd reference them by ID and avoid cascading."
- "Strictly speaking, A **depends on** B, because a change in B's API would force A to change."
- "I'd **wrap the collection rather than extend it**; composition keeps us decoupled from the parent's internals."
- "For money, I use `BigDecimal` **built from strings**, with an **explicit rounding mode**, and I compare with `compareTo`."
- "Comparing `Integer`s with `==` only works **by accident** inside the cache range, so I always use `equals`."
- "Strings are **immutable**, so concatenating in a loop is quadratic; I'd use a `StringBuilder` or `String.join`."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
