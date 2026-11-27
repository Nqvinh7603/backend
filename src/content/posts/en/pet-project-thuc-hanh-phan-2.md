---
title: "Judgment drills for backend interviews: Java Core, Spring Boot and the web"
description: "Memorised answers break at the next question: what would you do. How to answer through the failure mode and the evidence, which defaults to pick (equals, pass-by-value, interfaces, constructor injection, idempotency), and drills on reviewing AI-written code, choosing designs and reading incidents."
date: 2026-11-17
area: java-core
level: junior
kind: practice
series: backend-fundamentals
tags: [pass-by-value, equals-hashcode, abstract-class-vs-interface, constructor-injection, https]
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · [2. APIs and overbooking](/en/posts/pet-project-api-va-trien-khai) · **3. Interview review** · [4. Recursion and sorting](/en/posts/bai-tap-de-quy-va-sap-xep) · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · [6. SQL on the E-Learning database](/en/posts/bai-tap-sql-e-learning)

:::summary
```mermaid
flowchart LR
  D["Memorised<br/>definition"] --> F["When it breaks"]
  F --> E["Proof: test,<br/>command, metric"]
  E --> Q["Default, and<br/>when to change it"]
```

- Good interview questions and production incidents ask the same thing: "this broke, what do you do".
- Answer in four steps: a one-line definition, the failure mode, the proof, the default choice.
- `Integer` compared with `==` works up to 127 and fails from 128; override `equals` and you must override `hashCode`.
- Java is always pass-by-value; overloads are chosen at compile time, overrides at runtime.
- POST isn't idempotent: retrying after a timeout creates duplicates unless there's an idempotency key.

**Read on if:** you have a backend interview coming up, or you let AI draft your answers and want to know which ones will get challenged.
:::

::::sheet
### JDK, JRE and JVM
Three nested boxes: the **JVM** runs bytecode, the **JRE** adds the standard library to run it, the **JDK** adds tools to write and build. Since Java 11 Oracle ships only the JDK; Temurin still publishes JRE builds, or build your own runtime with `jlink`.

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

## 1. The real problem

A candidate answers "POST isn't idempotent" in five seconds. The follow-up: "The gateway retries after a 2-second timeout and 1.8% of bookings are duplicated. What do you do?" Silence. Memorised answers stop exactly where the interviewer starts scoring.

## 2. Why memorising isn't enough

**Key idea:** every fundamental has a concrete failure mode; interviewers and production incidents both ask about the failure, not the definition.

```mermaid
flowchart TD
  K["A fundamental"] --> A["Definition: everyone knows it"]
  K --> B["Failure mode: which input breaks it"]
  B --> C["Proof: red test, log, metric"]
  C --> D["Decision: default, when to change"]
```

The failure modes aren't Java-specific:

| Fact | Failure mode | In other languages |
| --- | --- | --- |
| `==` compares identity, `equals` compares content | `Integer` values from 128 compared with `==` give `false` | Python `is` on ints outside -5..256; JavaScript `===` on two objects |
| `equals` goes with `hashCode` | a `HashSet` holds two "equal" elements | in Python, defining `__eq__` sets `__hash__` to `None` |
| Pass-by-value | reassigning a parameter is invisible to the caller | same in Go, Python, JavaScript |
| POST isn't idempotent | a retry after a timeout creates a duplicate | every HTTP API, every gateway that retries |

## 3. Mental model

**Key idea:** answer in four steps (one line, failure mode, proof, default) and always be able to say when you'd **change** the default.

The last column is what scores:

| Default | Use when | Don't use when (switch to) |
| --- | --- | --- |
| Interface for the contract | you need mocks, one class plays several roles, several providers | subclasses share state and an algorithm skeleton: abstract class |
| `ArrayList` | index access, sequential iteration | adding and removing at both ends: `ArrayDeque` |
| Constructor injection, `final` fields | required dependencies | optional dependencies: setter injection |
| Path variable `/users/1` | identifying one resource | filtering, sorting, paging: query params |
| `PUT` with a client-generated id | operations that must be safe to retry | creation where the server generates the id: `POST` with an idempotency key |
| Compare wrappers with `equals` | every `Integer` or `Long` that may be null | primitive `int` variables: `==` is correct |

::::deep[Describing a project on your CV and in interviews: the six-point template]
Put your effort into point 5 (the problem and the fix) and point 6 (a measured result). For a junior, the pet project *is* the project to pitch (example: [the hotel pet project](/en/posts/pet-project-thuc-hanh)).

1. Project name → 2. role → 3. team size → 4. main function and users → 5. **problem and fix** (real skill) → 6. **measured result** (turns "done" into "done well").

CV: 3–4 lines; spoken: about 60 seconds, one or two sentences per point, pausing after points 5 and 6 so the interviewer can choose where to dig.

*The numbers in these examples are illustrative, not real measurements.*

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

Every number and keyword on your CV invites a follow-up:

- Which isolation level, why, and what if you left the default? ([transactions and locking](/en/posts/transaction-isolation-locking))
- If traffic grew 10x, what breaks first? (the connection pool, row locks on the room, a query missing an index)
- Which parts did you build yourself? What would you do differently?

:::pitfall[A number on your CV that you can't explain backfires]{level=junior}
"Fast API" says nothing; "< 200 ms" without knowing average or p95, how many requests, or how much data is worse: the interviewer doubts everything else.

Only list numbers you **measured yourself**. List "Kafka" or "Redis" and be ready to say why and what happens when it fails. Make clear which part *you* did, not "we did" throughout.
:::

**Tell me about a project you worked on** (junior). Follow the six-point template in about a minute, then let the interviewer pick where to dig. For example: "Hotel Booking System: I was the backend developer in a team of four; guests book rooms and staff manage them. The hardest part was two people booking the same room at the same moment; I used a transaction with a conditional update so only one booking succeeds. The booking API's p95 is under 200 ms at 100 concurrent users."

**Your CV says "API p95 < 200 ms". How did you measure that?** (mid). Give the full measurement setup: tool, scenario, data, environment, and make clear the metric is a percentile, not an average.

- Tool, scenario: k6, JMeter or Gatling; how many concurrent users, for how long, read/write mix.
- Data, environment: how many rows; local or staging, and its specs.
- Metric: p95/p99 (95% of requests are faster than this); averages hide slow requests.

Mention the bottleneck you fixed (an index, a bigger connection pool). Measured only on your laptop? Say so: honesty about a measurement's limits beats a pretty number.
::::

## 4. In Java

**Key idea:** the three most-asked failure modes fit in a few lines; if you can run them, you can answer the follow-up.

```java
Integer reserved = 200, requested = 200;
System.out.println(reserved == requested);      // false: outside the -128..127 cache
System.out.println(reserved.equals(requested)); // true

static void print(Object o) { System.out.println("Object"); }
static void print(String s) { System.out.println("String"); }
Object o = "hello";
print(o);            // "Object": overloads are chosen by the DECLARED type, at compile time

static void rename(List<String> names)  { names.add("B"); }            // mutates the shared object
static void replace(List<String> names) { names = new ArrayList<>(); } // only changes the copy
List<String> names = new ArrayList<>(List.of("A"));
rename(names); replace(names);
System.out.println(names);                      // [A, B]
```

Other languages: Go compares structs with `==` by value but pointers by address; C# has `ReferenceEquals` and `Equals`; Node.js compares objects with `===` by identity. The outputs in the comments were run on JDK 21. Topic-by-topic review is in the folds below and in [Java basics](/en/posts/java-co-ban), [OOP](/en/posts/lap-trinh-huong-doi-tuong) and [Data structures](/en/posts/cau-truc-du-lieu).

::::deep[JDK, JRE and JVM]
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

:::til[Since Java 11 Oracle ships no separate JRE; use jlink for a minimal runtime]{level=mid}
Oracle ships only the JDK. Use `jlink` for a runtime with only the modules you need, or Temurin or Corretto JDK/JRE images in Docker. Eclipse Temurin still publishes JRE builds for every version.
:::

The JVM (Java Virtual Machine) runs bytecode, the intermediate code in `.class` files. JIT turns hot code into machine code at runtime; GC cleans up unused objects; the JVM also manages memory. Each OS has its own JVM, but the bytecode is the same: "write once, run anywhere". JRE stands for Java Runtime Environment, JDK for Java Development Kit.
::::

::::deep[OOP: the four pillars, real encapsulation (the Wallet example) and composition over inheritance]
| Pillar | In Java |
| --- | --- |
| **Encapsulation**: hide state, change it only through controlled behaviour | `private` fields, methods that preserve invariants |
| **Inheritance**: reuse and extend a superclass | `extends`, one superclass |
| **Abstraction**: use it through "what it can do" | `interface`, `abstract class` |
| **Polymorphism**: same call, behaviour depends on the actual object | Overriding (runtime); overloading (compile time) |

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

::::deep[`==`, `equals()` and `hashCode`]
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
::::

::::deep[Access modifiers, `final`, static vs instance]
Widening: `private` (same class) → (default / package-private) (same package) → `protected` (plus subclasses in other packages, through inheritance) → `public` (everywhere).

Since Java 9 there are **modules** (`module-info.java`): a `public` class in a package that isn't `exports`-ed is invisible to other modules.

| Modifier | Same class | Same package | Subclass (other package) | Everywhere |
| --- | --- | --- | --- | --- |
| `private` | ✓ | | | |
| (default / package-private) | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ (through inheritance) | |
| `public` | ✓ | ✓ | ✓ | ✓ |

`final` on a variable: assigned once (the object can still change); on a method: no overriding; on a class: no extending. Java 17 added `sealed`: it restricts *which* classes may extend a type, more flexible than `final`. For a `final` reference, the *reference* can't change. Records are implicitly final.

:::til[The Java Memory Model guarantees final field visibility after the constructor]{level=senior}
The Java Memory Model is the set of rules for when one thread sees another thread's data. It guarantees that once the constructor finishes, other threads see the correct values of `final` fields without synchronisation. This is the foundation of immutable objects.
:::

| `final` on | Meaning |
| --- | --- |
| Variable | Assigned once; the *object* can still change (`final List<String> l` still allows `l.add(...)`) |
| Method | Subclasses can't override it |
| Class | Can't be extended (`String`, wrappers, records) |

Static belongs to the class and can't be overridden (only method hiding); instance belongs to the object and dispatches on the runtime type. Overusing static (mutable static state) is hard to test because you can't mock it: one reason Spring uses beans and DI.

| | Static | Instance |
| --- | --- | --- |
| Belongs to | The class: `Math.max(a, b)` | Each object: `order.total()`, has `this` |
| Overriding | No (method hiding) | Yes, by runtime type |
| Use for | Utilities, factories (`List.of`) | State-dependent behaviour |
::::

::::deep[Overloading vs overriding, the diamond problem, abstract class or interface]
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
```

Java has no multiple class inheritance. If `C extends A, B` and both `A` and `B` define `hello()` (or the same field), which does `C` get? Java chooses **one superclass, many interfaces**. This is the diamond problem; inheriting *state* from several parents also complicates initialisation and memory layout.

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

:::tradeoff[Abstract class or interface]{level=mid}
**Default to an interface**: easy to mock, one class can play several roles. **Abstract class** when subclasses share state and an algorithm skeleton (*template method*): an `AbstractPaymentProcessor` already does validate → charge → log, subclasses only implement `charge`. Java 17+: a `sealed interface` plus `record`s for a closed set of types.
:::

| | Abstract class | Interface |
| --- | --- | --- |
| State (instance fields) | Yes | No (only `static final` constants) |
| Constructors | Yes | No |
| Methods with bodies | Yes | `default`, `static`, `private` (Java 8/9+) |
| How many per class | One | Many |
| Meaning | "is a": shared skeleton | "can do": a contract |
::::

::::deep[Java is always pass-by-value]
Parameters always receive a copy. For references, what gets copied is *the value of the reference*: a method **can modify the object**, but **can't make the caller's variable point to a different object**. Like handing over a photocopy of your address: they can repaint the house, but editing the copy leaves your original unchanged.

```java
static void rename(Person p) { p.setName("B"); }      // mutates the shared object -> caller sees it
static void replace(Person p) { p = new Person("C"); } // only changes the local copy of the reference -> caller doesn't

Person me = new Person("A");
rename(me);   System.out.println(me.getName());   // B
replace(me);  System.out.println(me.getName());   // still B
```

"Java has no pointers" is the wrong reason: references *are* pointers (hence `NullPointerException`), just without pointer arithmetic.
::::

::::deep[Common data structures: arrays, linked lists, stacks, queues]
By index: array/`ArrayList` O(1), `LinkedList` O(n); a stack is LIFO, a queue FIFO.

:::tradeoff[ArrayList, LinkedList, ArrayDeque or a plain array]{level=mid}
`ArrayList` beats `LinkedList` almost every time thanks to cache locality; for both ends use `ArrayDeque`; plain arrays when the size is fixed, you need maximum speed, or to avoid boxing.
:::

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

::::deep[Spring Boot: IoC, three ways to inject, reading URL parameters]
Spring creates and wires objects for you (IoC); dependencies come from outside (DI), preferably through the constructor ([IoC and DI](/en/posts/ioc-va-dependency-injection)).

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

Inversion of Control: your code doesn't create and wire objects itself but hands that job to the framework. Beans are objects managed by Spring; the container reads the configuration (annotations). DI: dependencies are "injected" from outside; with a constructor, required dependencies are explicit.

The Service holds business logic and transactions. Supporting pieces around Controller (HTTP) → Service → Repository (data): DTOs (objects that carry data across the API), entities, mappers, exception handlers, config. `@RequestBody` takes the JSON body.
::::

::::deep[The web: HTTP methods, HTTPS and how the TLS handshake works (TLS 1.3, HSTS)]
Which methods are safe (don't change data) and idempotent (many calls, same result):

| Group | Methods |
| --- | --- |
| Safe and idempotent | GET, HEAD, OPTIONS |
| Idempotent, not safe | PUT (replace the whole resource), DELETE |
| Not idempotent | POST; PATCH not guaranteed |

| Method | Used for | Safe | Idempotent |
| --- | --- | --- | --- |
| GET | Read a resource | ✓ | ✓ |
| POST | Create / perform an action | | |
| PUT | Replace a whole resource | | ✓ |
| PATCH | Partial update | | Not guaranteed |
| DELETE | Delete | | ✓ |
| HEAD / OPTIONS | Fetch headers / ask about capabilities (CORS preflight) | ✓ | ✓ |

HTTPS is HTTP over **TLS**, like a sealed, tamper-evident envelope: **confidentiality**, **integrity** (packets can't be altered undetected), **server authentication** (a CA-signed certificate proves it's really `example.com`). Ports 80 and 443; HTTPS is mandatory today. TLS does nothing for application bugs: SQL injection or broken authorization travel through the encrypted channel just fine.

- Confidentiality: a man in the middle can't read the traffic. A CA is a certificate authority.
- During the handshake, both sides use asymmetric cryptography (ECDHE key exchange plus a certificate signature) to agree on a session key.
- Then the data is encrypted symmetrically (AES-GCM, ChaCha20) because it's much faster.
- TLS 1.3 cuts the handshake to one round trip.
- Browsers only speak HTTP/2 over TLS. The HSTS header tells browsers to always use HTTPS for that domain.
::::

## 5. Working with AI

**Key idea:** AI drafts definitions well; you check the failure modes, the versions and every number yourself.

**Delegate to AI:** playing an interviewer who pushes back, generating parameterised tests for failure modes (127, 128, `null`), summarising an RFC or Spring docs, drafting a CV from your notes.

**Check in AI-written code:**

- [ ] Every `Integer`, `Long`, `Boolean` is compared with `equals` or `Objects.equals`, never `==`.
- [ ] Every class that overrides `equals` overrides `hashCode` on the same fields (or is a `record`).
- [ ] Required dependencies come through the constructor into `final` fields; no `@Autowired` on fields.
- [ ] A `POST` endpoint that can be retried has an idempotency key and a unique constraint in the database.
- [ ] Every Java or Spring version mentioned has been checked against the official release notes.
- [ ] Every number on the CV or in an answer is one you measured, with the tool and conditions.

**Sample prompt:**

```text
You are a backend interviewer. Ask me about equals/hashCode, pass-by-value
and HTTP idempotency, one question at a time.
After each answer, ask exactly one "if ... what would you do" follow-up
about its failure mode. Score on four points: definition, failure mode,
proof (test, log, metric), default and when to change it. Don't give the answer before I reply.
```

## 6. Exercises for the AI era

**Key idea:** practise judgment, not recall: review what AI wrote, choose a design, read an incident.

### Exercise 1: Review an AI `Integer` refactor

AI changed `int qty` to `Integer qty` to allow nulls, described as "refactor only, behaviour unchanged, tests still green". The tests use quantities 2 and 5. Find the bug, name a test that proves it, fix it.

```java
record Line(String sku, Integer qty) {}

boolean sameQuantity(Line ordered, Line shipped) {
    return ordered.qty() == shipped.qty();
}
```

::::deep[Solution 1: the Integer cache and a parameterised test]
The bug: `==` on two `Integer`s compares identity. From -128 to 127 `Integer.valueOf` returns cached objects, so tests pass; from 128 up each boxing creates a new object.

Run on JDK 21 (two independently created `Line`s):

```text
2 ai=true fixed=true
127 ai=true fixed=true
128 ai=false fixed=true
200 ai=false fixed=true
null ai=true fixed=true
```

Fix: `return Objects.equals(ordered.qty(), shipped.qty());`. Proving test: a `@ParameterizedTest` with 127, 128, 1000 and `null`. The upper bound of the cache can be raised with `-XX:AutoBoxCacheMax`, so a test that passes on one machine can fail on another: one more reason never to rely on `==`.
::::

### Exercise 2: Choose between two payment designs

The service supports VNPay and MoMo, with a third gateway coming. AI offers two options: **A** is an `abstract class AbstractPaymentProcessor` with validate → charge → log built in and `@Autowired private AuditLog`; **B** is `interface PaymentGateway { ChargeResult charge(Payment p); }` plus a `PaymentFlow` that takes a `List<PaymentGateway>` through its constructor. Choose, explain, and say what would change your choice.

::::deep[Solution 2: interface plus composition, and when template method wins]
Choose **B**. Each gateway is a bean, so adding one is adding a class; `PaymentFlow` is testable with `new PaymentFlow(List.of(fakeGateway))` without Spring. The validate → charge → log order stays fixed because it lives in one place, `PaymentFlow`.

A has two problems: field injection in the parent makes every subclass hard to test, and subclasses are coupled to the parent's details (fragile base class).

Switch to **A** when subclasses genuinely share state (a retry counter, a shared configured HTTP client) and the step order must be enforced by the type. Then make the skeleton method `final` and inject through the constructor. If gateways are written by another team or as external plugins, B is even clearer because they implement a single method.
::::

### Exercise 3: Read a double-booking incident

After enabling retries at the gateway (2-second timeout, 1 retry), one hour of dashboard shows: 12,400 `POST /bookings` requests, 3.1% timeouts, 220 duplicate bookings (same guest, room and date, about 2 seconds apart). The app logs show no errors. Diagnose, list what you do in the first 15 minutes, and give the root fix.

::::deep[Solution 3: a non-idempotent POST meets a retry]
Diagnosis: the first request is slow but still succeeds; after 2 seconds the gateway resends and the server creates a second booking. The ~2-second gap and the clean logs are the giveaway. POST isn't idempotent, so retrying it isn't safe.

First 15 minutes: disable retries for `POST` at the gateway (keep them for GET), write a query listing the duplicates for refunds or cancellation, tell customer support.

Root fix:

- The client sends an `Idempotency-Key` header (a UUID per click); the server stores the key with the result and returns the stored result when it sees the key again. The header is still an IETF Internet-Draft, not an RFC, but many payment APIs use the same approach.
- A unique constraint in the database is the last safety net, alongside the overbooking logic from [part 2](/en/posts/pet-project-api-va-trien-khai).
- Find out why the first request takes over 2 seconds (row locks on the room, a missing index); see also [idempotency in distributed systems](/en/posts/idempotency-trong-he-thong-phan-tan).
::::

## Remember

- [ ] Answer a fundamentals question in four steps: definition, failure mode, proof, default.
- [ ] `equals` defaults to `==`; it always goes with `hashCode`; compare wrappers with `equals`.
- [ ] `print(o)` with `Object o = "hello"` calls `print(Object)`: overloads are chosen at compile time.
- [ ] Java is pass-by-value: `rename` is visible, `replace` isn't.
- [ ] Explain why retrying a POST creates duplicates and fix it with an idempotency key.
- [ ] Pitch the project in 60 seconds in six points and explain how every number was measured.
- [ ] Make AI push back on your answers, and check every version and number it gives you.

Algorithms are in [part 4](/en/posts/bai-tap-de-quy-va-sap-xep), databases in [part 5](/en/posts/bai-tap-sql-join-group-by). For the AI era: [Reviewing AI-written code](/en/posts/duyet-code-ai-viet).

## Useful phrases for interviews

- "Java is strictly pass-by-value; for objects, what gets copied is the reference."
- "By default, equals is just reference equality, unless the class overrides it."
- "I go with constructor injection so dependencies are explicit and can be final."
- "Encapsulation isn't about getters and setters; it's about the object protecting its own invariants."
- "Overloading is resolved at compile time from the declared types; overriding is resolved at runtime from the actual object."
- "I default to an interface for the contract and reach for an abstract class only when subclasses genuinely share state."
- "ArrayList beats LinkedList almost every time because of cache locality; for a double-ended queue I use ArrayDeque."
- "HTTPS protects data in transit and authenticates the server, but it does nothing for SQL injection or broken authorization."
- "Before I pick a default, I ask what its failure mode is and how I'd prove it with a test."
- "A retried POST needs an idempotency key, otherwise a timeout turns into a duplicate order."

## References

- [Oracle: Significant Changes in JDK 11](https://docs.oracle.com/en/java/javase/25/migrate/significant-changes-jdk-11.html) (Oracle stopped shipping a separate JRE and Server JRE)
- [Eclipse Temurin on Docker Hub](https://hub.docker.com/_/eclipse-temurin) (JRE images for every version; `jlink` recommended)
- [Spring Framework: Using `@Autowired`](https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired.html) (a single constructor needs no `@Autowired`)
- [RFC 9110: HTTP Semantics, §9.2 Common Method Properties](https://www.rfc-editor.org/rfc/rfc9110#section-9.2) (safe, idempotent)
- [IETF draft: The Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/)
- [RFC 8446: TLS 1.3](https://www.rfc-editor.org/rfc/rfc8446)
- [Python: Data model, `__hash__`](https://docs.python.org/3/reference/datamodel.html#object.__hash__) and [the -5..256 small-int cache](https://docs.python.org/3/c-api/long.html#c.PyLong_FromLong)
