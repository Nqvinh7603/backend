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

After [part 1](/en/posts/pet-project-thuc-hanh) and [part 2](/en/posts/pet-project-api-va-trien-khai), this post **reviews the fundamentals** as interview questions: Java Core, Spring Boot, the web, where popular answers go wrong, and how to pitch your project. Algorithms are in [part 4](/en/posts/bai-tap-de-quy-va-sap-xep), databases in [part 5](/en/posts/bai-tap-sql-join-group-by).

:::summary
- JDK = JRE + build tools; JRE = JVM + standard library; since Java 11 there's no separate JRE.
- The default `equals()` is just `==`; override `equals` and you must override `hashCode`.
- Overloading is chosen at compile time by declared type; overriding at runtime by actual type.
- Java is **always** pass-by-value; for objects, what gets copied is the reference.
- HTTPS = HTTP over TLS: confidentiality, integrity, server authentication; it doesn't fix application bugs.
- Pitch your project in six points; only list numbers you measured.

**Picture it:** each heading is a flashcard: answer it yourself first, then flip to the example and the common mistakes.
:::

::::sheet
### JDK, JRE and JVM
Three nested boxes: the **JVM** runs bytecode, the **JRE** adds the standard library to run it, the **JDK** adds tools to write and build. Since Java 11 there's no separate JRE.

```mermaid
flowchart TD
  subgraph JDK["JDK: javac, jar, jshell"]
    subgraph JRE["JRE: standard library"]
      V["JVM: class loader, JIT, GC"]
    end
  end
```

### equals and hashCode
`==` on references asks "is it the same object?". **`equals()` defaults to `==`**; it compares content only when the class overrides it.

```java
String a = new String("hi"), b = new String("hi");
a == b;        // false: two objects
a.equals(b);   // true: String overrides it
Integer p = 128, q = 128;
p == q;        // false: outside cache -128..127
```

### Overload, override, pass-by-value
**Overloads** are picked at compile time by declared type; **overrides** at run time by the real type. Java **always passes by value**; for objects, the reference is what gets copied.

| Question | Short answer |
| --- | --- |
| `Object o = "hi"; print(o)` | calls `print(Object)` |
| Can an override change the return type? | yes, to a subtype |
| Reassign the parameter to a new object? | the caller doesn't see it |

### Sensible defaults
Pick the safe default; change it only for a **concrete reason**.

- **Interfaces** for contracts; abstract classes for shared state
- **`ArrayList`**; both ends: `ArrayDeque`
- **Constructor injection**: `final` fields, test with `new`
- Path variables identify, query params filter

### The web, and telling your project
HTTPS = HTTP over **TLS**: encryption, integrity, server authentication. Tell your project with the **six-point frame**, focusing on the problem solved and measured results.

| Method | Safe | Idempotent |
| --- | --- | --- |
| GET | yes | yes |
| PUT, DELETE | no | yes |
| POST | no | no |

### Remember
- Override `equals` and you must override `hashCode`.
- Getters and setters on every field aren't encapsulation.
- Always compare wrappers with `equals`, never `==`.
- Only put numbers on your CV that you measured yourself.
### Interview points
- Pass-by-value or by reference? → Always by value; objects copy the reference.
- Why constructor injection? → `final` dependencies, never missing.
- ArrayList or LinkedList? → Almost always ArrayList, thanks to cache locality.
### Common mistakes
- Explaining pass-by-value with "Java has no pointers".
- Saying overrides need the same return type, forgetting covariant returns.
- Writing "p95 < 200 ms" without being able to explain how you measured it.
::::

## 1. Java Core review

**Key idea:** each answer fits in one sentence; the bonus points are where popular answers go wrong: `equals`, return types when overriding, pass-by-value ([Java basics](/en/posts/java-co-ban), [OOP](/en/posts/lap-trinh-huong-doi-tuong), [Data structures](/en/posts/cau-truc-du-lieu)).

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

The **JVM** runs `.class` bytecode (loads classes, verifies bytecode, interprets + JIT, GC); the **JRE** adds the standard library, enough to *run*; the **JDK** adds `javac`, `jar`, `jshell`, `jcmd`..., enough to *write and build*.

:::til[Since Java 11 there is no separate JRE; use jlink for a minimal runtime]{level=mid}
Oracle no longer ships a separate JRE. Use `jlink` for a runtime with only the modules you need, or Temurin or Corretto JDK/JRE images in Docker.
:::

::::deep[What the JVM does]
The JVM (Java Virtual Machine) runs bytecode, the intermediate code in `.class` files. JIT turns hot code into machine code at runtime; GC cleans up unused objects; the JVM also manages memory. Each OS has its own JVM, but the bytecode is the same: "write once, run anywhere". JRE stands for Java Runtime Environment, JDK for Java Development Kit.
::::

### What is OOP? The four pillars

| Pillar | In Java |
| --- | --- |
| **Encapsulation**: hide state, change it only through controlled behaviour | `private` fields, methods that preserve invariants |
| **Inheritance**: reuse and extend a superclass | `extends`, one superclass |
| **Abstraction**: use it through "what it can do" | `interface`, `abstract class` |
| **Polymorphism**: same call, behaviour depends on the actual object | Overriding (runtime); overloading (compile time) |

::::deep[A senior's take: real encapsulation (the Wallet example) and composition over inheritance]
OOP organises a program into objects that interact through methods; each object bundles data (state) with the behaviour (methods) that operates on it. Two points that score: a getter and setter for every field is **not** encapsulation, and favour composition over inheritance. Invariants are conditions that must always hold; overriding uses dynamic dispatch (the method is picked at runtime); abstraction means not caring "how it does it".

A getter and setter for every field is just a public field with extra steps. Real encapsulation means the object protects its own invariants:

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

On inheritance: it couples a subclass tightly to its parent's implementation details (the *fragile base class* problem: changing the parent breaks the child). Use it only for genuine "is-a" relationships and parents designed to be extended. Otherwise, let one object hold another and call it (composition).
::::

### `==` vs `equals()`

:::pitfall[equals() defaults to ==, and overriding equals means overriding hashCode]{level=junior}
`==` compares **values** for primitives and asks **is it the same object** for references. "`equals()` compares values" is incomplete: `Object.equals()`, a method on `Object`, **is `==` by default**, comparing contents only in classes that override it (`String`, `Integer`, `LocalDate`, records).

Override `equals` and you **must override `hashCode`**, or `HashMap`/`HashSet` misbehave.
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

Widening: `private` (same class) → (default / package-private) (same package) → `protected` (plus subclasses in other packages, through inheritance) → `public` (everywhere).

Since Java 9 there are **modules** (`module-info.java`): a `public` class in a package that isn't `exports`-ed is invisible to other modules.

::::deep[Access modifier table]
| Modifier | Same class | Same package | Subclass (other package) | Everywhere |
| --- | --- | --- | --- | --- |
| `private` | ✓ | | | |
| (default / package-private) | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ (through inheritance) | |
| `public` | ✓ | ✓ | ✓ | ✓ |
::::

### `final`

`final` on a variable: assigned once (the object can still change); on a method: no overriding; on a class: no extending.

Java 17 added `sealed`: it restricts *which* classes may extend a type, more flexible than `final`.

::::deep[final and threads: the Java Memory Model guarantee]
For a `final` reference, the *reference* can't change. Records are implicitly final.

:::til[The Java Memory Model guarantees final field visibility after the constructor]{level=senior}
The Java Memory Model is the set of rules for when one thread sees another thread's data. It guarantees that once the constructor finishes, other threads see the correct values of `final` fields without synchronisation. This is the foundation of immutable objects.
:::

| `final` on | Meaning |
| --- | --- |
| Variable | Assigned once; the *object* can still change (`final List<String> l` still allows `l.add(...)`) |
| Method | Subclasses can't override it |
| Class | Can't be extended (`String`, wrappers, records) |
::::

### Static vs instance methods

Static belongs to the class and can't be overridden (only method hiding); instance belongs to the object and dispatches on the runtime type.

Overusing static (mutable static state) is hard to test because you can't mock it: one reason Spring uses beans and DI.

::::deep[Static vs instance table]
| | Static | Instance |
| --- | --- | --- |
| Belongs to | The class: `Math.max(a, b)` | Each object: `order.total()`, has `this` |
| Overriding | No (method hiding) | Yes, by runtime type |
| Use for | Utilities, factories (`List.of`) | State-dependent behaviour |
::::

### Overloading vs overriding

| | Overloading | Overriding |
| --- | --- | --- |
| Parameters | **Different** (count, types, order); a different return type alone is **not** enough | **Same** |
| Chosen at | Compile time, by declared type | Runtime, by actual type |

:::pitfall[An overriding method doesn't need the same return type (covariant return type)]{level=junior}
The return type may be a subtype (*covariant return type*). You can't reduce visibility (`public` → `protected` is an error) or throw broader checked exceptions; always use `@Override`.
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

### Java has no multiple class inheritance: the diamond problem

If `C extends A, B` and both `A` and `B` define `hello()` (or the same field), which does `C` get? Java chooses **one superclass, many interfaces**.

::::deep[The diamond of behaviour still exists: interface default methods]
This is the diamond problem; inheriting *state* from several parents also complicates initialisation and memory layout.

Since Java 8, interfaces can have `default` methods, so a diamond of *behaviour* can still happen. Java makes you resolve it explicitly:

```java
interface Flyer  { default String move() { return "fly"; } }
interface Swimmer { default String move() { return "swim"; } }

class Duck implements Flyer, Swimmer {
    @Override public String move() {                    // mandatory, otherwise it won't compile
        return Flyer.super.move() + " & " + Swimmer.super.move();
    }
}
```
::::

### Choosing between abstract class and interface

:::tradeoff[Abstract class or interface]{level=mid}
**Default to an interface**: easy to mock, one class can play several roles. **Abstract class** when subclasses share state and an algorithm skeleton (*template method*): an `AbstractPaymentProcessor` already does validate → charge → log, subclasses only implement `charge`. Java 17+: a `sealed interface` plus `record`s for a closed set of types.
:::

::::deep[Abstract class vs interface table]
| | Abstract class | Interface |
| --- | --- | --- |
| State (instance fields) | Yes | No (only `static final` constants) |
| Constructors | Yes | No |
| Methods with bodies | Yes | `default`, `static`, `private` (Java 8/9+) |
| How many per class | One | Many |
| Meaning | "is a": shared skeleton | "can do": a contract |
::::

### Java is always pass-by-value

For references, what gets copied is *the value of the reference*: a method **can modify the object**, but **can't make the caller's variable point to a different object**. Like handing over a photocopy of your address: they can repaint the house, but editing the copy leaves your original unchanged.

```java
static void rename(Person p) { p.setName("B"); }      // mutates the shared object -> caller sees it
static void replace(Person p) { p = new Person("C"); } // only changes the local copy of the reference -> caller doesn't

Person me = new Person("A");
rename(me);   System.out.println(me.getName());   // B
replace(me);  System.out.println(me.getName());   // still B
```

"Java has no pointers" is the wrong reason: references *are* pointers (hence `NullPointerException`), just without pointer arithmetic. Parameters always receive a copy.

### Common data structures; arrays vs linked lists; stacks vs queues

By index: array/`ArrayList` O(1), `LinkedList` O(n); a stack is LIFO, a queue FIFO.

:::tradeoff[ArrayList, LinkedList, ArrayDeque or a plain array]{level=mid}
`ArrayList` beats `LinkedList` almost every time thanks to cache locality; for both ends use `ArrayDeque`; plain arrays when the size is fixed, you need maximum speed, or to avoid boxing.
:::

::::deep[Full tables: common collections, and array vs linked list complexity]
| Structure | Traits / used for |
| --- | --- |
| Array / `ArrayList` | O(1) by index; insert at front/middle O(n) |
| `LinkedList` | O(n) by index; insert O(1) if you hold the node |
| Stack (LIFO) | Call stacks, undo, DFS, bracket matching |
| Queue (FIFO) | Task queues, BFS, producer–consumer buffers |

LIFO: last in, first out; FIFO: first in, first out. Arrays use contiguous memory, so inserting at the front or middle shifts elements; with a `LinkedList`, finding the node is still O(n). Cache locality: data sits together, so the CPU reads it fast. Boxing means wrapping `int` in `Integer`.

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
| Add/remove at the end | O(1) amortised (averaged over many appends) | O(1) |
| Add/remove at the front or middle | O(n) (shift elements) | O(1) *if you already hold the node*; finding it is still O(n) |
| Memory | Contiguous, CPU-cache friendly | Two pointers + an object header per node, scattered |
::::

## 2. Spring Boot review

**Key idea:** Spring creates and wires objects for you (IoC); dependencies come from outside (DI), preferably through the constructor ([IoC and DI](/en/posts/ioc-va-dependency-injection)).

**IoC**: no hand-written `new OrderService(new OrderRepository(...))`; the Spring **container** creates **beans**, manages their lifecycle and wires them. **DI** comes in three flavours:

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

Constructor injection: `final` fields, the object is always valid, test with a plain `new` without Spring; too many parameters signals a class doing too much. With one constructor you don't need `@Autowired`.

Layers Controller → Service → Repository: see [part 2](/en/posts/pet-project-api-va-trien-khai).

**Reading parameters from the URL:**

```java
// GET /users?page=1&size=20
@GetMapping("/users")
List<UserDto> list(@RequestParam(defaultValue = "0") int page,
                   @RequestParam(defaultValue = "20") int size) { ... }

// GET /users/1
@GetMapping("/users/{id}")
UserDto get(@PathVariable long id) { ... }

// Many query params -> bind them into one object (a record) via data binding
record UserFilter(String city, Integer minAge) {}
@GetMapping("/users/search")
List<UserDto> search(UserFilter filter) { ... }
```

**Path variables** identify a *resource* (`/users/1`), **query params** *filter, sort and paginate* (`?city=hanoi&page=2`). There's also `@RequestBody`, `@RequestHeader` and `@CookieValue` ([REST APIs](/en/posts/thiet-ke-rest-api-spring-boot)).

::::deep[IoC, beans and layers]
Inversion of Control: your code doesn't create and wire objects itself but hands that job to the framework. Beans are objects managed by Spring; the container reads the configuration (annotations). DI: dependencies are "injected" from outside; with a constructor, required dependencies are explicit. The Service holds business logic and transactions. Supporting pieces around Controller (HTTP) → Service → Repository (data): DTOs (objects that carry data across the API), entities, mappers, exception handlers, config. `@RequestBody` takes the JSON body.
::::

## 3. Web review

**Key idea:** remember which methods are safe (don't change data) and idempotent (many calls, same result); HTTPS is HTTP over TLS.

| Group | Methods |
| --- | --- |
| Safe and idempotent | GET, HEAD, OPTIONS |
| Idempotent, not safe | PUT (replace the whole resource), DELETE |
| Not idempotent | POST; PATCH not guaranteed |

HTTPS is HTTP over **TLS**, like a sealed, tamper-evident envelope: **confidentiality**, **integrity** (packets can't be altered undetected), **server authentication** (a CA-signed certificate proves it's really `example.com`). Ports 80 and 443; HTTPS is mandatory today.

::::deep[Full HTTP method table and how the TLS handshake works (TLS 1.3, HSTS)]
| Method | Used for | Safe | Idempotent |
| --- | --- | --- | --- |
| GET | Read a resource | ✓ | ✓ |
| POST | Create / perform an action | | |
| PUT | Replace a whole resource | | ✓ |
| PATCH | Partial update | | Not guaranteed |
| DELETE | Delete | | ✓ |
| HEAD / OPTIONS | Fetch headers / ask about capabilities (CORS preflight) | ✓ | ✓ |

- Confidentiality: a man in the middle can't read the traffic. A CA is a certificate authority.
- During the handshake, both sides use asymmetric cryptography (ECDHE key exchange plus a certificate signature) to agree on a session key.
- Then the data is encrypted symmetrically (AES-GCM, ChaCha20) because it's much faster.
- TLS 1.3 cuts the handshake to one round trip.
- Browsers only speak HTTP/2 over TLS. The HSTS header tells browsers to always use HTTPS for that domain.
::::

## Remember

- [ ] `equals` defaults to `==`; it always goes with `hashCode`.
- [ ] `print(o)` with `Object o = "hello"` calls `print(Object)`: overloads are chosen at compile time.
- [ ] Java is pass-by-value: `rename` is visible, `replace` isn't.
- [ ] Interface by default; abstract class for shared state; `ArrayDeque` for both ends.
- [ ] Constructor injection, `final` fields.
- [ ] Pitch the project in 60 seconds in six points and explain how every number was measured.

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

**Key idea:** put your effort into point 5 (the problem and the fix) and point 6 (a measured result); only list numbers you measured and can explain.

For a junior, the pet project *is* the project to pitch (example: [the hotel pet project](/en/posts/pet-project-thuc-hanh)).

### The six-point template

1. Project name → 2. role → 3. team size → 4. main function and users → 5. **problem and fix** (real skill) → 6. **measured result** (turns "done" into "done well").

CV: 3–4 lines; spoken: about 60 seconds, one or two sentences per point, pausing after points 5 and 6 so the interviewer can choose where to dig.

*The numbers in this appendix's examples are illustrative, not real measurements.*

::::deep[The six points filled in with the hotel pet project, a sample CV entry and where the tech stack fits]
| # | Point | Example (hotel pet project) | Why the interviewer needs it |
| --- | --- | --- | --- |
| 1 | Project name | Hotel Booking System | Easy to refer back to and dig into |
| 2 | Role | Backend Developer | Shows what you owned; follow-ups will target it |
| 3 | Team size | 4 people (2 backend, 1 frontend, 1 tester), or "solo" | Shows scope: did you do everything, or coordinate, review and split work |
| 4 | Main function and users | Hotel staff manage rooms; travellers search and book rooms | Shows the business problem, not just the tech stack |
| 5 | Problem you hit and how you solved it | Two guests booking the same room at once caused overbooking; solved with a MySQL transaction plus a conditional update, see [preventing overbooking](/en/posts/pet-project-api-va-trien-khai) | This is where real skill shows; the interviewer will dig here |
| 6 | Result, as a **measurable number** | Booking API p95 < 200 ms at 100 concurrent users (measured with k6), zero double bookings in a 1,000-parallel-request test | A number turns "done" into "done well", and gives the interviewer something to probe |

The CV version:

> **Hotel Booking System** · Backend Developer · team of 4 · Java 21, Spring Boot, MySQL
> A system for hotel staff to manage rooms and for guests to search and book them. Prevented double booking under concurrent requests with a transaction and a conditional update; wrote integration tests with Testcontainers. Booking API p95 < 200 ms at 100 concurrent users; zero overbookings in a 1,000-parallel-request load test.

:::tradeoff[Listing technologies vs describing problems you solved]{level=junior}
- **Listing technologies** ("Spring Boot, JPA, MySQL, Docker, Redis"): easy to write and gets you past HR keyword filters, but doesn't set you apart from someone who followed a tutorial.
- **Describing the problem and the fix** ("prevented overbooking with a conditional update inside a transaction"): harder to write, but shows you understand *why*. It also steers the interview toward your strongest ground.
- A sensible mix: one short tech-stack line for the filters, and the rest spent on problems, solutions and measured results.
:::
::::

### Prepare for the follow-up questions

Every number and keyword on your CV invites a follow-up:

- Which isolation level, why, and what if you left the default? ([transactions and locking](/en/posts/transaction-isolation-locking))
- If traffic grew 10x, what breaks first? (the connection pool, row locks on the room, a query missing an index)
- Which parts did you build yourself? What would you do differently?

:::pitfall[A number on your CV that you can't explain backfires]{level=junior}
"Fast API" says nothing; "< 200 ms" without knowing average or p95, how many requests, or how much data is worse: the interviewer doubts everything else.

Only list numbers you **measured yourself**. List "Kafka" or "Redis" and be ready to say why and what happens when it fails. Make clear which part *you* did, not "we did" throughout.
:::

:::interview[Tell me about a project you worked on.]{level=junior}
**Follow the six-point template in about a minute, then let the interviewer pick where to dig.**
:::

:::interview[Your CV says "API p95 < 200 ms". How did you measure that?]{level=mid}
**Give the full measurement setup: tool, scenario, data, environment, and make clear the metric is a percentile, not an average.**
:::

::::deep[Sample answers to both interview questions]
**Your project:** For example: "Hotel Booking System: I was the backend developer in a team of four; guests book rooms and staff manage them. The hardest part was two people booking the same room at the same moment; I used a transaction with a conditional update so only one booking succeeds. The booking API's p95 is under 200 ms at 100 concurrent users."

**Measuring p95:**

- Tool, scenario: k6, JMeter or Gatling; how many concurrent users, for how long, read/write mix.
- Data, environment: how many rows; local or staging, and its specs.
- Metric: p95/p99 (95% of requests are faster than this); averages hide slow requests.

Mention the bottleneck you fixed (an index, a bigger connection pool). Measured only on your laptop? Say so: honesty about a measurement's limits beats a pretty number.
::::
