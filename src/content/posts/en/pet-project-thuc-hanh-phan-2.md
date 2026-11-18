---
title: "Backend interview review: Java Core, Spring Boot and the web"
description: "A quick pre-interview review of the fundamentals: JDK/JRE/JVM, the four OOP pillars, == vs equals, final, overloading vs overriding, pass-by-value, data structures, IoC/DI, URL parameters and HTTPS."
date: 2026-11-17
area: java-core
level: junior
kind: practice
series: backend-fundamentals
tags: [pass-by-value, equals-hashcode, abstract-class-vs-interface, constructor-injection, https]
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · [2. APIs and overbooking](/en/posts/pet-project-api-va-trien-khai) · **3. Interview review** · [4. Recursion and sorting](/en/posts/bai-tap-de-quy-va-sap-xep) · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · [6. SQL on the E-Learning database](/en/posts/bai-tap-sql-e-learning)

Besides the hotel booking pet project in [part 1](/en/posts/pet-project-thuc-hanh) and [part 2](/en/posts/pet-project-api-va-trien-khai), the course's practice sessions include a **fundamentals review** in interview-question form. This post collects the Java Core, Spring Boot and web parts of that review, with the places where I think the original answers are wrong. The algorithms review goes with the recursion and sorting exercises in [part 4](/en/posts/bai-tap-de-quy-va-sap-xep); the database review goes with the two SQL exercise sets in [part 5](/en/posts/bai-tap-sql-join-group-by).

How to use it: treat it as flashcards, answer each heading yourself before reading the explanation.

## 1. Java Core review

More detail in [Java basics](/en/posts/java-co-ban), [Object-oriented programming](/en/posts/lap-trinh-huong-doi-tuong) and [Data structures](/en/posts/cau-truc-du-lieu).

### JDK vs JRE vs JVM

```mermaid
flowchart LR
  subgraph JDK[JDK]
    direction LR
    T[javac, jar, jshell,<br/>jdb, jcmd, jlink...]
    subgraph JRE[JRE]
      L[Standard library<br/>java.base, java.sql...]
      subgraph JVM[JVM]
        C[Class loader → bytecode verifier →<br/>interpreter + JIT → GC]
      end
    end
  end
```

- **JVM** (Java Virtual Machine): runs `.class` bytecode. It loads classes, verifies bytecode, interprets it and JIT-compiles hot code to machine code, and manages memory and GC. The JVM is what makes Java "write once, run anywhere": each OS has its own JVM, but the bytecode is the same.
- **JRE** (Java Runtime Environment): the JVM plus the standard library, enough to *run* programs.
- **JDK** (Java Development Kit): the JRE plus development tools (`javac`, `jar`, `jshell`, `jcmd`...), enough to *write and build* them.

:::til[Since Java 11 there is no separate JRE; use jlink for a minimal runtime]{level=mid}
An update: since Java 11, Oracle no longer ships a separate JRE. The modern approach is to use `jlink` to build a minimal runtime containing only the modules your app needs, or to use a distribution's JDK/JRE images (Temurin, Corretto) in Docker.
:::

### What is OOP? The four pillars

OOP organises a program into **objects**. Each object bundles **data (state)** with the **behaviour (methods)** that operates on it, and objects interact by calling each other's methods.

| Pillar | Core idea | In Java |
| --- | --- | --- |
| **Encapsulation** | Hide internal state; only allow changes through controlled behaviour | `private` fields, public methods that preserve invariants |
| **Inheritance** | A subclass reuses and extends its superclass | `extends`; exactly one superclass |
| **Abstraction** | Use something through "what it can do", not "how it does it" | `interface`, `abstract class` |
| **Polymorphism** | The same call behaves differently depending on the actual object | Overriding (runtime, dynamic dispatch); overloading is compile-time polymorphism |

A senior's take on encapsulation: a getter and setter for every field is **not** encapsulation. It's a public field with extra steps. Real encapsulation means the object protects its own invariants:

```java
public class Wallet {
    private BigDecimal balance = BigDecimal.ZERO;

    public void withdraw(BigDecimal amount) {
        if (amount.signum() <= 0) throw new IllegalArgumentException("amount must be positive");
        if (balance.compareTo(amount) < 0) throw new InsufficientFundsException(balance, amount);
        balance = balance.subtract(amount);
    }

    public BigDecimal balance() { return balance; }   // no setBalance()
}
```

And on inheritance: "favour composition over inheritance". Inheritance couples a subclass tightly to its parent's implementation details (the *fragile base class* problem). Use it only for genuine "is-a" relationships and parents designed to be extended.

### `==` vs `equals()`

- `==` compares **values** for primitives, and for references it checks **whether both variables point to the same object**.
- `equals()` is a method on `Object`. **By default it is exactly `==`.** It only compares content when a class overrides it (as `String`, `Integer`, `LocalDate` and records do).

:::pitfall[equals() defaults to ==, and overriding equals means overriding hashCode]{level=junior}
The slides say "`equals()` compares values", which is incomplete: `Object.equals()` **is `==` by default** and only compares contents when the class overrides it (as `String`, `Integer`, `LocalDate` and records do). And whenever you override `equals`, you **must override `hashCode`** consistently, or `HashMap`/`HashSet` will misbehave.
:::

```java
String a = new String("hi"), b = new String("hi");
System.out.println(a == b);        // false: two different objects
System.out.println(a.equals(b));   // true: String overrides equals

Integer x = 127, y = 127, p = 128, q = 128;
System.out.println(x == y);        // true: Integer caches -128..127
System.out.println(p == q);        // false: outside the cache, two objects. Always use equals with wrappers!

record Point(int x, int y) {}      // records generate equals/hashCode from their components
System.out.println(new Point(1, 2).equals(new Point(1, 2)));   // true
```

### Access modifiers

| Modifier | Same class | Same package | Subclass (other package) | Everywhere |
| --- | --- | --- | --- | --- |
| `private` | ✓ | | | |
| (default / package-private) | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ (through inheritance) | |
| `public` | ✓ | ✓ | ✓ | ✓ |

Since Java 9 there's one more layer: **modules** (`module-info.java`). A `public` class in a package that isn't `exports`-ed is still invisible to other modules.

### `final`

- **`final` variable**: assigned exactly once. For references, the *reference* can't change but the *object* can (`final List<String> l` still allows `l.add(...)`).
- **`final` method**: subclasses can't override it.
- **`final` class**: can't be extended (`String`, the wrappers; records are implicitly final).

:::til[The Java Memory Model guarantees final field visibility after the constructor]{level=senior}
`final` fields get a Java Memory Model guarantee. Once the constructor finishes, other threads see their correct values without synchronisation, which is the foundation of immutable objects.
:::

- Java 17 added `sealed`, which restricts *which* classes may extend a type: more flexible than `final`.

### Static vs instance methods

| | Static | Instance |
| --- | --- | --- |
| Belongs to | The class | Each object |
| Called as | `Math.max(a, b)` | `order.total()` |
| Can use `this` and instance fields | No | Yes |
| Overriding | No (only method hiding) | Yes, dispatched on the runtime type |
| Use for | Pure utility functions, factory methods (`List.of`) | Behaviour that depends on object state |

Overusing static (mutable static state, static calls everywhere) makes code hard to test because you can't substitute or mock it. That's one reason Spring uses beans and DI.

### Overloading vs overriding

- **Overloading**: several methods with the same name in a class (or its hierarchy) but **different parameter lists** (count, types, order). A different return type alone is **not** enough. The compiler picks the method at compile time based on the declared types of the arguments.
- **Overriding**: a subclass redefines a superclass method with **the same name and parameter list**. The JVM picks the method at runtime based on the object's actual type.

:::pitfall[An overriding method doesn't need the same return type (covariant return type)]{level=junior}
A correction to the slides: an overriding method's return type **doesn't have to be identical**. It may be a subtype (*covariant return type*). Other rules: you can't reduce visibility (`public` → `protected` is an error), you can't throw broader checked exceptions, and you should always use `@Override` so the compiler catches typos.
:::

```java
class Shape { Shape copy() { return new Shape(); } }
class Circle extends Shape {
    @Override Circle copy() { return new Circle(); }   // valid: covariant return type
}

static void print(Object o) { System.out.println("Object"); }
static void print(String s) { System.out.println("String"); }
Object o = "hello";
print(o);   // prints "Object": overloads are chosen by the DECLARED type at compile time
```

### Why doesn't Java allow multiple class inheritance?

To avoid the **diamond problem**: if `C extends A, B` and both `A` and `B` define `hello()` (or the same field), which one does `C` get? Inheriting *state* from multiple parents also complicates initialisation and memory layout. Java's choice: **one superclass, many interfaces**.

Since Java 8, interfaces can have `default` methods, so a diamond of *behaviour* can still happen, and Java makes you resolve it explicitly:

```java
interface Flyer  { default String move() { return "fly"; } }
interface Swimmer { default String move() { return "swim"; } }

class Duck implements Flyer, Swimmer {
    @Override public String move() {                    // mandatory, otherwise it won't compile
        return Flyer.super.move() + " & " + Swimmer.super.move();
    }
}
```

### Abstract class or interface?

| | Abstract class | Interface |
| --- | --- | --- |
| State (instance fields) | Yes | No (only `static final` constants) |
| Constructors | Yes | No |
| Methods with bodies | Yes | `default`, `static`, `private` (Java 8/9+) |
| How many per class | One | Many |
| Meaning | "is a": a shared skeleton for a family of closely related classes | "can do": a capability or contract |

:::tradeoff[Abstract class or interface]{level=mid}
When to use which: **default to an interface** for contracts (easy to mock, and a class can play several roles). Use an abstract class when subclasses genuinely share state and a common algorithm skeleton (*template method*), for example an `AbstractPaymentProcessor` that already does validate → charge → log, where subclasses only implement `charge`. In Java 17+, a `sealed interface` plus `record`s is a neat way to model a closed set of types.
:::

### Is Java pass-by-value or pass-by-reference?

**Always pass-by-value.** For reference types, what gets copied is *the value of the reference* (the object's address). So a method can **modify the object** through that copy, but it **can't make the caller's variable point to a different object**.

```java
static void rename(Person p) { p.setName("B"); }      // mutates the shared object -> caller sees it
static void replace(Person p) { p = new Person("C"); } // only changes the local copy of the reference -> caller doesn't

Person me = new Person("A");
rename(me);   System.out.println(me.getName());   // B
replace(me);  System.out.println(me.getName());   // still B
```

The reason given in the slides ("Java has no pointers") isn't accurate: Java references essentially *are* pointers (hence `NullPointerException`), there's just no pointer arithmetic. The real reason is the method-call semantics: parameters always receive a copy.

### Common data structures; arrays vs linked lists; stacks vs queues

| Interface | Common implementations | Notes |
| --- | --- | --- |
| `List` | `ArrayList`, `LinkedList` | Ordered, duplicates allowed |
| `Set` | `HashSet`, `LinkedHashSet`, `TreeSet` | No duplicates; Tree keeps order |
| `Map` | `HashMap`, `LinkedHashMap`, `TreeMap`, `ConcurrentHashMap` | Key → value |
| `Queue` / `Deque` | `ArrayDeque`, `PriorityQueue`, `LinkedList` | FIFO, double-ended, priority |
| Stack | `ArrayDeque` (push/pop) | Avoid the legacy `Stack` class (synchronised, extends `Vector`) |

| Operation | Array / `ArrayList` | Linked list / `LinkedList` |
| --- | --- | --- |
| Access by index | O(1) | O(n) |
| Add/remove at the end | O(1) amortised | O(1) |
| Add/remove at the front or middle | O(n) (shift elements) | O(1) *if you already hold the node*; finding it is still O(n) |
| Memory | Contiguous, CPU-cache friendly | Two pointers + an object header per node, scattered |

:::tradeoff[ArrayList, LinkedList, ArrayDeque or a plain array]{level=mid}
In practice `ArrayList` beats `LinkedList` almost every time thanks to cache locality; for adding/removing at both ends, use `ArrayDeque`. Use plain arrays when the size is fixed and you need maximum performance (or primitives without boxing).
:::

A **stack** is LIFO (last in, first out): call stacks, undo, DFS, bracket matching. A **queue** is FIFO (first in, first out): task queues, BFS, buffers between producers and consumers.

## 2. Spring Boot review

More in [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection).

**Inversion of Control (IoC)**: instead of your code creating and wiring objects itself (`new OrderService(new OrderRepository(...))`), you hand that job to the framework. The Spring **container** reads the configuration (annotations), creates **beans**, manages their lifecycle and wires them together.

**Dependency Injection (DI)** is how IoC is implemented: dependencies are supplied from outside. Three ways in Spring:

```java
@Service
class OrderService {
    private final OrderRepository repo;              // 1. Constructor injection: preferred
    OrderService(OrderRepository repo) { this.repo = repo; }
}

@Service
class ReportService {
    private Mailer mailer;
    @Autowired void setMailer(Mailer mailer) { this.mailer = mailer; }   // 2. Setter: for optional dependencies
}

@Service
class LegacyService {
    @Autowired private AuditLog auditLog;           // 3. Field injection: discouraged
}
```

Why constructor injection: fields can be `final` (immutable), required dependencies are explicit, the object is always in a valid state, you can test with a plain `new` without Spring, and too many constructor parameters is a signal that the class does too much. With a single constructor you don't even need `@Autowired`.

**Layers** (covered in depth in [part 2](/en/posts/pet-project-api-va-trien-khai)): Controller (HTTP) → Service (business logic, transactions) → Repository (data), plus supporting pieces: DTOs, entities, mappers, exception handlers, config.

**Reading parameters from the URL:**

```java
// GET /users?page=1&size=20
@GetMapping("/users")
List<UserDto> list(@RequestParam(defaultValue = "0") int page,
                   @RequestParam(defaultValue = "20") int size) { ... }

// GET /users/1
@GetMapping("/users/{id}")
UserDto get(@PathVariable long id) { ... }

// Many query params -> bind them into one object (a record)
record UserFilter(String city, Integer minAge) {}
@GetMapping("/users/search")
List<UserDto> search(UserFilter filter) { ... }
```

The convention: **path variables** identify a *resource* (`/users/1`), **query params** *filter, sort and paginate* (`?city=hanoi&page=2`). There's also `@RequestBody` (the JSON body), `@RequestHeader` and `@CookieValue`. REST details are in [Web and REST APIs](/en/posts/thiet-ke-rest-api-spring-boot).

## 3. Web review

**Common HTTP methods:**

| Method | Used for | Safe | Idempotent |
| --- | --- | --- | --- |
| GET | Read a resource | ✓ | ✓ |
| POST | Create / perform an action | | |
| PUT | Replace a whole resource | | ✓ |
| PATCH | Partial update | | Not guaranteed |
| DELETE | Delete | | ✓ |
| HEAD / OPTIONS | Fetch headers / ask about capabilities (CORS preflight) | ✓ | ✓ |

**HTTP vs HTTPS:** HTTPS is HTTP over **TLS**. TLS gives you three things: **confidentiality** (a man in the middle can't read the traffic), **integrity** (packets can't be altered undetected) and **server authentication** (a CA-signed certificate proves you're really talking to `example.com`). During the TLS handshake, both sides use asymmetric cryptography (ECDHE key exchange plus a certificate signature) to agree on a session key, then switch to symmetric encryption (AES-GCM, ChaCha20) for the data because it's much faster. Default ports are 80 and 443. TLS 1.3 cuts the handshake to one round trip. Today HTTPS is mandatory (browsers only speak HTTP/2 over TLS, and the HSTS header tells browsers to always use HTTPS).

## Interview questions

### Junior

:::interview[When you override equals(), what else must you do, and why?]{level=junior}

Override `hashCode()` so that objects that are `equals` have the same hash code. `HashMap`/`HashSet` find the bucket by hashCode first and only then compare with equals; if two equal objects have different hashes, the map treats them as different keys. Records and Lombok's `@EqualsAndHashCode` generate both for you.
:::

:::interview[When do you use @PathVariable vs @RequestParam?]{level=junior}

PathVariable for the part of the path that identifies a resource (`/users/1`). RequestParam for the query string, usually filtering, sorting and pagination, optionally with defaults (`?page=2&size=20`).
:::

:::interview[Is Java pass-by-value or pass-by-reference?]{level=junior}

Always pass-by-value. For objects the value being copied is the reference, so a method can modify the object's contents, but reassigning the parameter to a new object isn't visible to the caller.
:::

### Mid

:::interview[Why prefer constructor injection?]{level=mid}

Dependencies can be `final`, the object is never missing a dependency, required dependencies are visible in the signature, you can test with `new` without a container, and dependency cycles are detected at startup. A very long constructor is a sign the class breaks single responsibility.
:::

:::interview[Abstract class or interface after Java 8: how do you choose?]{level=mid}

Interfaces for contracts and capabilities: a class can implement many, and default methods let an API evolve without breaking existing implementations. Abstract classes when you need shared state, constructors, or a common algorithm skeleton (template method) for a family of closely related classes. Default to an interface; Java 17 adds sealed interfaces to restrict the set of implementations.
:::

:::interview[ArrayList or LinkedList?]{level=mid}

Almost always ArrayList: O(1) access, contiguous memory that's friendly to the CPU cache, and amortised O(1) appends. LinkedList only has a theoretical edge when inserting or removing in the middle while already holding an iterator at that spot, but it uses much more memory and iterates slowly. For a double-ended queue, use ArrayDeque.
:::

:::interview[What does HTTPS protect, and what doesn't it protect?]{level=mid}

It protects the confidentiality and integrity of data in transit, and authenticates the server through its certificate. It doesn't protect data once it reaches the server (storage, logs), bugs in the application itself (SQL injection, broken authorisation), or metadata such as IP addresses and the domain name (SNI is still visible unless ECH is used).
:::

## Useful phrases for interviews

- "Java is strictly pass-by-value; for objects, what gets copied is the reference."
- "By default, equals is just reference equality, unless the class overrides it."
- "I go with constructor injection so dependencies are explicit and can be final."
- "Encapsulation isn't about getters and setters; it's about the object protecting its own invariants."
- "Overloading is resolved at compile time from the declared types; overriding is resolved at runtime from the actual object."
- "I default to an interface for the contract and reach for an abstract class only when subclasses genuinely share state."
- "ArrayList beats LinkedList almost every time because of cache locality; for a double-ended queue I use ArrayDeque."
- "HTTPS protects data in transit and authenticates the server, but it does nothing for SQL injection or broken authorization."

## Appendix: describing a project on your CV and in interviews

"Tell me about a project you worked on" comes up in almost every interview, and for a junior the pet project *is* that project. The course sketched a six-point template on the whiteboard; here it is in my own words, filled in with this series' own [hotel booking pet project](/en/posts/pet-project-thuc-hanh).

### The six-point template

| # | Point | Example (hotel pet project) | Why the interviewer needs it |
| --- | --- | --- | --- |
| 1 | Project name | Hotel Booking System | Easy to refer back to and dig into |
| 2 | Role | Backend Developer | Shows what you owned; follow-ups will target it |
| 3 | Team size | 4 people (2 backend, 1 frontend, 1 tester), or "solo" | Shows scope: did you do everything, or coordinate, review and split work |
| 4 | Main function and users | Hotel staff manage rooms; travellers search and book rooms | Shows the business problem, not just the tech stack |
| 5 | Problem you hit and how you solved it | Two guests booking the same room at once caused overbooking; solved with a MySQL transaction plus a conditional update, see [preventing overbooking](/en/posts/pet-project-api-va-trien-khai) | This is where real skill shows; the interviewer will dig here |
| 6 | Result, as a **measurable number** | Booking API p95 < 200 ms at 100 concurrent users (measured with k6), zero double bookings in a 1,000-parallel-request test | A number turns "done" into "done well", and gives the interviewer something to probe |

*The numbers in this table and the sample below are illustrative, not real measurements. On your CV, only put numbers you measured yourself and can explain.*

The CV version (3–4 lines is enough):

> **Hotel Booking System** · Backend Developer · team of 4 · Java 21, Spring Boot, MySQL
> A system for hotel staff to manage rooms and for guests to search and book them. Prevented double booking under concurrent requests with a transaction and a conditional update; wrote integration tests with Testcontainers. Booking API p95 < 200 ms at 100 concurrent users; zero overbookings in a 1,000-parallel-request load test.

The spoken version (about 60 seconds) follows the same six points, one or two sentences each, and pauses after points 5 and 6 so the interviewer can choose where to dig.

### Prepare for the follow-up questions

Every number and every keyword on your CV is an invitation to ask more. Have answers ready for at least these:

- "Which isolation level did you use, and why? What happens if you leave the default?" (review [transactions, isolation levels and locking](/en/posts/transaction-isolation-locking)).
- "How did you measure 200 ms: average or p95/p99? How many users, how much data, which tool, what hardware?"
- "If traffic grew 10x, what would break first?" (the connection pool, row locks on the room, a search query missing an index).
- "Which parts did you build yourself, and which were someone else's?" and "What would you do differently?"

:::pitfall[A number on your CV that you can't explain backfires]{level=junior}
"Fast API" or "optimized performance" says nothing; but writing "< 200 ms" and then not knowing whether it's the average or p95, how many requests it was measured with, or on how much data, is worse: the interviewer starts doubting everything else. Only put numbers you **measured yourself** and can describe the conditions for. The same goes for keywords: if you list "Kafka" or "Redis", be ready to say why you needed it and what happens when it fails. One more common mistake: saying "we did" throughout; make clear which part *you* did.
:::

:::tradeoff[Listing technologies vs describing problems you solved]{level=junior}
- **Listing technologies** ("Spring Boot, JPA, MySQL, Docker, Redis"): easy to write and gets you past HR keyword filters, but doesn't set you apart from someone who followed a tutorial.
- **Describing the problem and the fix** ("prevented overbooking with a conditional update inside a transaction"): harder to write, but shows you understand *why*, and steers the interview toward your strongest ground.
- A sensible mix: one short tech-stack line for the filters, and the rest spent on problems, solutions and measured results.
:::

:::interview[Tell me about a project you worked on.]{level=junior}
Follow the template: project name; role (Backend Developer); team size and which part you owned; what the system does and for whom; the hardest problem and how you solved it; the result with a number. For example: "Hotel Booking System. I was the backend developer in a team of four. Guests book rooms and staff manage them. The hardest part was two people booking the same room at the same moment; I used a transaction with a conditional update so only one booking succeeds. The booking API's p95 is under 200 ms at 100 concurrent users." Keep it to about a minute, then let the interviewer pick where to dig.
:::

:::interview[Your CV says "API p95 < 200 ms". How did you measure that?]{level=mid}
Give the full measurement setup: the tool (k6, JMeter, Gatling), the scenario (how many concurrent users, for how long, read/write mix), the data (how many rows in the tables), the environment (local machine or staging, and its specs), and that the metric is a percentile (p95/p99) rather than an average, because averages hide slow requests. Add the bottleneck you found and what you changed (say, an index or a bigger connection pool). If you only measured on your laptop, say so; being honest about the limits of a measurement earns more credit than a pretty number.
:::

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
