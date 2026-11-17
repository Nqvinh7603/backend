---
title: "Practice part 2: recursion, sorting and SQL exercises plus a backend interview review"
description: "My solutions to the recursion, sorting and two SQL exercise sets, plus a pre-interview review of Java Core, Spring Boot, algorithms, databases and the web."
date: 2026-11-17
area: database
level: junior
kind: practice
series: backend-fundamentals
tags: [recursion, sorting, left-join, group-by-having, normalization, sargable]
---

[Part 1](/en/posts/pet-project-thuc-hanh) went from requirements to the design of a booking system. The practice sessions have another half: **exercise walkthroughs** (recursion, sorting, two sets of SQL questions) and a **fundamentals review** in interview-question form covering Java Core, Spring Boot, algorithms, databases and the web. This post collects all of it, with my own solutions and the places where I think the original answers are wrong.

How to use it: treat the review sections as flashcards, and try the exercises yourself before reading the solutions.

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

**Layers** (covered in depth in [part 1](/en/posts/pet-project-thuc-hanh)): Controller (HTTP) → Service (business logic, transactions) → Repository (data), plus supporting pieces: DTOs, entities, mappers, exception handlers, config.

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

The convention: **path variables** identify a *resource* (`/users/1`), **query params** *filter, sort and paginate* (`?city=hanoi&page=2`). There's also `@RequestBody` (the JSON body), `@RequestHeader` and `@CookieValue`. REST details are in [Web and REST APIs](/en/posts/web-va-rest-api).

## 3. Algorithms review

More in [Basic algorithms](/en/posts/thuat-toan-co-ban).

**Complexity classes** (best to worst): O(1) constant, O(log n) logarithmic, O(n) linear, O(n log n), O(n²) quadratic, O(2ⁿ) exponential, O(n!) factorial. There's **time** and **space** complexity, and best / average / worst cases (Big-O usually refers to the worst or amortised case).

| Sorting algorithm | Best | Average | Worst | Extra space | Stable |
| --- | --- | --- | --- | --- | --- |
| Bubble sort | O(n) | O(n²) | O(n²) | O(1) | Yes |
| Selection sort | O(n²) | O(n²) | O(n²) | O(1) | No |
| Insertion sort | O(n) | O(n²) | O(n²) | O(1) | Yes |
| Merge sort | O(n log n) | O(n log n) | O(n log n) | O(n) | Yes |
| Quick sort | O(n log n) | O(n log n) | O(n²) | O(log n) | No |
| Heap sort | O(n log n) | O(n log n) | O(n log n) | O(1) | No |

:::til[Arrays.sort uses Dual-Pivot Quicksort for primitives and TimSort for objects]{level=mid}
What Java actually uses: `Arrays.sort(int[])` is a **Dual-Pivot Quicksort** (fast, and stability doesn't matter for primitives); `Arrays.sort(Object[])` and `List.sort` use **TimSort** (stable, and O(n) on nearly sorted data).
:::

| Search | Complexity | Requirement |
| --- | --- | --- |
| Linear | O(n) | None |
| Binary | O(log n) | Sorted data with O(1) random access |
| Hash table (`HashMap`) | O(1) average | Worst case O(log n) since Java 8 (buckets become trees) |
| Balanced tree (`TreeMap`) | O(log n) | When you need ordering or range queries |
| Graph traversal BFS/DFS | O(V + E) | |

## 4. Web review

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

## 5. Database review

More in [Databases](/en/posts/database).

An **ERD** (Entity Relationship Diagram) describes data with **entities** (they become tables), **attributes** (columns, including the primary key) and **relationships** with their **cardinality**:

- **1–1**: a user has one profile. Implemented with a unique foreign key (or a shared primary key).
- **1–N**: a customer has many orders. Implemented with a foreign key on the "many" side.
- **N–M**: students and courses. Implemented with a junction table holding two foreign keys.

**Join types:**

```mermaid
flowchart LR
  I[INNER JOIN<br/>only rows that match in both tables]
  L[LEFT JOIN<br/>every left row + matching right rows, NULL when no match]
  R[RIGHT JOIN<br/>the mirror of LEFT]
  F[FULL OUTER JOIN<br/>everything from both sides - MySQL lacks it, emulate with LEFT UNION RIGHT]
  C[CROSS JOIN<br/>Cartesian product]
  S[SELF JOIN<br/>a table joined to itself]
```

**GROUP BY, HAVING and aggregate functions:** aggregate functions (`COUNT`, `SUM`, `AVG`, `MIN`, `MAX`) collapse many rows into one value. `GROUP BY` splits rows into groups so you aggregate per group. `WHERE` filters **rows before** grouping; `HAVING` filters **groups after** aggregation. Note that `COUNT(*)` counts rows while `COUNT(col)` skips NULLs, which decides the result of a LEFT JOIN.

**The logical order of a SELECT:**

```mermaid
flowchart LR
  A[FROM / JOIN] --> B[WHERE] --> C[GROUP BY] --> D[HAVING] --> E[SELECT<br/>expressions, aliases, window functions] --> F[DISTINCT] --> G[ORDER BY] --> H[LIMIT / OFFSET]
```

Consequences: you can't use a SELECT alias in WHERE (it doesn't exist yet), but you can in ORDER BY. MySQL relaxes the rules and allows aliases in HAVING, but PostgreSQL and standard SQL don't. This is the *logical* order; the optimiser may execute things differently as long as the result is the same.

**Normalisation:**

- **1NF**: every cell holds one atomic value, no repeating groups. Wrong: a `phones = "0901,0902"` column. Right: a `user_phone(user_id, phone)` table.
- **2NF**: 1NF, and every non-key column depends on the **whole** primary key (only relevant for composite keys). Wrong: `enrollment(student_id, course_id, course_title)`, where `course_title` depends only on `course_id`. Right: move `course_title` to `course`.
- **3NF**: 2NF, and no **transitive dependencies** (non-key columns depending on other non-key columns). Wrong: `employee(id, dept_id, dept_name)`, where `dept_name` depends on `dept_id`. Right: split out a `department` table.

:::tradeoff[Normalise or denormalise deliberately]{level=senior}
The senior view: normalise to avoid update anomalies; **denormalise deliberately** (pre-computed totals, price snapshots in orders, read models for reports) for fast reads, as long as you know who's responsible for keeping the copies in sync.
:::

## Exercises

### Exercise 1: Recursion

**Task (paraphrased):** Use recursion to (a) compute 2ⁿ, (b) compute xⁿ, (c) compute 1 + 2 + ... + n, (d) sum the even numbers in an integer array, (e) check whether an array is symmetric, (f) reverse a string.

The general recipe for recursion: a **base case** plus a **step that shrinks the problem** into a smaller instance of itself.

```java
public final class RecursionDrills {

    // (a) 2^n = 2 * 2^(n-1); stop at n = 0. A bit shift works too: 1L << n (n < 63)
    static long powerOfTwo(int n) {
        if (n < 0) throw new IllegalArgumentException("n must be >= 0");
        return n == 0 ? 1 : 2 * powerOfTwo(n - 1);
    }

    // (b) Straightforward: x^n = x * x^(n-1) -> O(n) calls, n frames deep
    static long powLinear(long x, int n) {
        return n == 0 ? 1 : x * powLinear(x, n - 1);
    }

    // (b) Better: fast exponentiation, x^n = (x^(n/2))^2 [* x if n is odd] -> O(log n)
    static long pow(long x, int n) {
        if (n < 0) throw new IllegalArgumentException("n must be >= 0");
        if (n == 0) return 1;
        long half = pow(x, n / 2);
        long sq = Math.multiplyExact(half, half);              // throws ArithmeticException on overflow
        return (n % 2 == 0) ? sq : Math.multiplyExact(sq, x);
    }

    // (c) S(n) = n + S(n-1); stop at n = 0. (In real code use n(n+1)/2, which is O(1))
    static long sum(int n) {
        return n <= 0 ? 0 : n + sum(n - 1);
    }

    // (d) Sum of even numbers from index i to the end
    static long sumEven(int[] a, int i) {
        if (i == a.length) return 0;
        int self = (a[i] % 2 == 0) ? a[i] : 0;                // a[i] % 2 == 0 also works for negatives
        return self + sumEven(a, i + 1);
    }

    // (e) Symmetric if both ends match and the middle is symmetric too
    static boolean isSymmetric(int[] a, int left, int right) {
        if (left >= right) return true;
        return a[left] == a[right] && isSymmetric(a, left + 1, right - 1);
    }

    // (f) reverse(s) = reverse(s[1..]) + s[0]: readable, but O(n^2) because each level builds a new string
    static String reverseNaive(String s) {
        return s.length() <= 1 ? s : reverseNaive(s.substring(1)) + s.charAt(0);
    }

    // (f) O(n) version: swap inside a char array with two pointers
    static String reverse(String s) {
        char[] c = s.toCharArray();
        swap(c, 0, c.length - 1);
        return new String(c);
    }
    private static void swap(char[] c, int l, int r) {
        if (l >= r) return;
        char t = c[l]; c[l] = c[r]; c[r] = t;
        swap(c, l + 1, r - 1);
    }

    public static void main(String[] args) {
        System.out.println(powerOfTwo(10));                                 // 1024
        System.out.println(pow(3, 13));                                     // 1594323
        System.out.println(sum(100));                                       // 5050
        System.out.println(sumEven(new int[]{1, 2, 3, 4, -6}, 0));          // 0
        System.out.println(isSymmetric(new int[]{1, 2, 3, 2, 1}, 0, 4));    // true
        System.out.println(reverse("backend"));                             // dnekcab
    }
}
```

What to keep in mind with recursion in Java:

:::pitfall[Deep recursion throws StackOverflowError and Java doesn't optimise tail calls]{level=mid}
Each call takes a **stack frame**. The default stack is around 512 KB–1 MB per thread, so recursion a few tens of thousands of levels deep (`sum(100_000)`) throws `StackOverflowError`. Java does **not** optimise tail calls, so rewriting in tail-recursive form won't save you.
:::

:::pitfall[long overflows silently]{level=junior}
`long` overflows silently: `powerOfTwo(64)` returns 0. Use `Math.multiplyExact` to detect it, or `BigInteger` for big numbers.
:::

:::tradeoff[Recursion or a loop]{level=mid}
With real data, simple linear problems (summing 1..n, summing the even numbers in an array, checking whether an array is symmetric) should be loops. Recursion pays off when the data is recursive by nature (trees, graphs) or for divide and conquer (merge sort, fast exponentiation).
:::

- The model answer in the slides calls a `pow2` function that is never defined; the version above is complete.

### Exercise 2: Alternating largest and smallest

**Task (paraphrased):** Given n distinct integers (n ≤ 1000), print them in the order largest, smallest, second largest, second smallest, and so on. For example `[9, 7, 12, 8, 6, 5]` → `12 5 9 6 8 7`.

**Solution:** sort ascending, then walk two pointers from both ends, taking right then left until they meet.

```java
import java.io.*;
import java.util.*;

public class MaxMinOrder {

    static int[] arrange(int[] input) {
        int[] a = input.clone();          // don't mutate the caller's array
        Arrays.sort(a);
        int[] out = new int[a.length];
        int lo = 0, hi = a.length - 1, k = 0;
        while (lo <= hi) {
            out[k++] = a[hi--];
            if (lo <= hi) out[k++] = a[lo++];
        }
        return out;
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StreamTokenizer st = new StreamTokenizer(in);   // faster than Scanner for large input
        st.nextToken();
        int n = (int) st.nval;
        int[] a = new int[n];
        for (int i = 0; i < n; i++) { st.nextToken(); a[i] = (int) st.nval; }

        StringJoiner sj = new StringJoiner(" ");
        for (int v : arrange(a)) sj.add(String.valueOf(v));
        System.out.println(sj);
    }
}
```

O(n log n) time because of the sort, O(n) space. Two small bugs in the original answer: it calls `sort(a)` without defining it (it should be `Arrays.sort(a)`), and when n is even it never prints a trailing newline, which glues consecutive test outputs together on judges that run multiple test cases.

### Exercise 3: SQL on a library database (15 questions)

The task uses a library database: books, publishers, members (library cards), employees and loan invoices. I renamed things to snake_case and **added a `return_date` column**: several questions ask about "not yet returned" and "returned on time", which can't be answered correctly without a return date.

```sql
publisher(pub_id PK, name, city)
book(book_id PK, title, pub_id FK, price, type)
member(card_no PK, name, address, phone)
employee(emp_id PK, name)
book_invoice(invoice_no PK, book_id FK, card_no FK, emp_id FK,
             date_out DATE, due_date DATE, return_date DATE NULL)  -- one invoice per book
```

**Q1. Books borrowed at least once, with their publisher.**

```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (SELECT 1 FROM book_invoice i WHERE i.book_id = b.book_id);
```

`EXISTS` stops at the first invoice and never produces duplicates; `JOIN ... DISTINCT title` would wrongly merge two different books that share a title.

**Q2. Number of books each publisher has published** (including publishers with none).

```sql
SELECT p.pub_id, p.name, COUNT(b.book_id) AS total_books
FROM publisher p
LEFT JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name;
```

:::pitfall[COUNT(*) after a LEFT JOIN counts an unmatched row as 1]{level=mid}
When counting across a `LEFT JOIN` (say, books per publisher), use `COUNT(b.book_id)`, not `COUNT(*)`: a publisher with no books still produces one row (with NULLs on the right), and `COUNT(*)` would count it as 1.
:::

**Q3. Books priced above the average, with their publisher.**

```sql
SELECT b.title, p.name AS publisher, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.price > (SELECT AVG(price) FROM book);
```

**Q4. Every member and how many books they've borrowed** (including members who never borrowed).

```sql
SELECT m.card_no, m.name, COUNT(i.invoice_no) AS total_borrowed
FROM member m
LEFT JOIN book_invoice i ON i.card_no = m.card_no
GROUP BY m.card_no, m.name;
```

**Q5. The most and least expensive books, with their publisher** (all of them if several share the price).

```sql
SELECT title, publisher, price
FROM (
  SELECT b.title, p.name AS publisher, b.price,
         RANK() OVER (ORDER BY b.price DESC) AS r_desc,
         RANK() OVER (ORDER BY b.price ASC)  AS r_asc
  FROM book b JOIN publisher p ON p.pub_id = b.pub_id
) t
WHERE r_desc = 1 OR r_asc = 1;
```

:::tradeoff[Fetching the max and min rows: a window function or two subqueries]{level=mid}
To fetch the rows with the highest and lowest price (keeping ties), two subqueries, `price = (SELECT MAX(...)) OR price = (SELECT MIN(...))`, work; the window-function version with `RANK() OVER (ORDER BY price ...)` (MySQL 8+) scans the table only once.
:::

**Q6. Total number of books published by all publishers.** The original task phrases this almost exactly like Q2; I read it as *one grand total*:

```sql
SELECT COUNT(*) AS total_books FROM book WHERE pub_id IS NOT NULL;
```

**Q7. Books with at least one loan returned on time, with their publisher.**

```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (
  SELECT 1 FROM book_invoice i
  WHERE i.book_id = b.book_id
    AND i.return_date IS NOT NULL
    AND i.return_date <= i.due_date
);
```

Correction: the original answer compares `due_date >= date_out`, which is practically always true (the due date is always after the loan date), so it says nothing about lateness. "On time" means comparing the **actual return date** with the due date.

**Q8. Members who have borrowed books, with their count, in descending order.**

```sql
SELECT m.*, COUNT(*) AS total_borrowed
FROM member m
JOIN book_invoice i ON i.card_no = m.card_no
GROUP BY m.card_no
ORDER BY total_borrowed DESC;
```

Correction: the original uses a `LEFT JOIN` (which includes members who never borrowed, contrary to the task) and has no `ORDER BY`. `SELECT m.*` with `GROUP BY m.card_no` is valid in MySQL because the columns are functionally dependent on the primary key.

**Q9. Publishers with at least two books.**

```sql
SELECT p.pub_id, p.name, COUNT(*) AS total_books
FROM publisher p
JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name
HAVING COUNT(*) >= 2;
```

**Q10. Members who borrowed "crime story" books at least twice.**

```sql
SELECT m.card_no, m.name, COUNT(*) AS crime_borrowed
FROM member m
JOIN book_invoice i ON i.card_no = m.card_no
JOIN book b         ON b.book_id = i.book_id
WHERE b.type = 'crime story'
GROUP BY m.card_no, m.name
HAVING COUNT(*) >= 2;
```

The original uses a `LEFT JOIN` and then filters `WHERE b.type = ...`. A condition on the right-hand table turns the LEFT JOIN into an INNER JOIN anyway, so write the INNER JOIN to make the intent clear. Also, `HAVING alias >= 2` only works in MySQL; `HAVING COUNT(*) >= 2` works everywhere.

**Q11. Books currently on loan and not returned, their loan date and days overdue.**

```sql
SELECT b.title, i.date_out, i.due_date,
       GREATEST(DATEDIFF(CURRENT_DATE, i.due_date), 0) AS days_overdue
FROM book_invoice i
JOIN book b ON b.book_id = i.book_id
WHERE i.return_date IS NULL;
```

Correction: the original only filters `due_date < NOW()` and never checks that the book is **unreturned**, so books returned long ago still show up as "overdue". `GREATEST(..., 0)` makes books that aren't due yet show 0 instead of a negative number.

**Q12. Unreturned books more than 7 days overdue, with their publisher.**

```sql
SELECT b.title, p.name AS publisher, DATEDIFF(CURRENT_DATE, i.due_date) AS days_overdue
FROM book_invoice i
JOIN book b      ON b.book_id = i.book_id
JOIN publisher p ON p.pub_id = b.pub_id
WHERE i.return_date IS NULL
  AND i.due_date < CURRENT_DATE - INTERVAL 7 DAY;
```

:::pitfall[Wrapping a column in a function makes the predicate non-sargable]{level=mid}
Writing the condition as `due_date < (a constant)` instead of `DATEDIFF(NOW(), due_date) > 7` lets MySQL use an index on `due_date` (wrapping the column in a function makes it *non-sargable*).
:::

**Q13. How many invoices each employee created today** (including employees with none).

```sql
SELECT e.emp_id, e.name, COUNT(i.invoice_no) AS invoices_today
FROM employee e
LEFT JOIN book_invoice i
       ON i.emp_id = e.emp_id
      AND i.date_out >= CURRENT_DATE
      AND i.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;
```

:::pitfall[A WHERE condition on the right-hand table turns a LEFT JOIN into an INNER JOIN]{level=mid}
The classic LEFT JOIN trap: putting a condition on the right-hand table (say, the invoice date) in `WHERE` removes the left-hand rows with no match (their right-hand columns are NULL), so the result can never contain a 0. Conditions on the right-hand table belong in `ON`. Using the range `[today, tomorrow)` instead of `DATE(date_out) = CURDATE()` keeps the index usable (and is correct even if `date_out` is a DATETIME).
:::

**Q14. Books from Hanoi publishers that have been borrowed, with their loan count.**

```sql
SELECT b.book_id, b.title, COUNT(*) AS times_borrowed
FROM book b
JOIN publisher p    ON p.pub_id = b.pub_id
JOIN book_invoice i ON i.book_id = b.book_id
WHERE p.city = 'Hanoi'
GROUP BY b.book_id, b.title;
```

**Q15. Books from Hanoi publishers priced below the average.**

```sql
SELECT b.title, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE p.city = 'Hanoi'
  AND b.price < (SELECT AVG(price) FROM book);
```

The task is ambiguous: the average of *all* books, or of *Hanoi* books? I took it literally (all books). If it means Hanoi books, the subquery must also filter on `city = 'Hanoi'`. At work, ask about ambiguities like this instead of guessing.

### Exercise 4: SQL on an online learning platform (9 questions)

The task uses an e-learning database (the slide shows the schema as an image, so I built an equivalent one): users have a student/teacher role and an account status; teachers teach courses; courses have chapters, chapters have lessons; students enrol in courses, complete lessons and rate courses.

```sql
app_user(id PK, username UK, full_name, role ENUM('STUDENT','TEACHER'), status ENUM('ACTIVE','INACTIVE'))
course(id PK, title, teacher_id FK -> app_user, status)
chapter(id PK, course_id FK, title, position)
lesson(id PK, chapter_id FK, title, position)
enrollment(student_id FK, course_id FK, enrolled_at, PRIMARY KEY (student_id, course_id))
lesson_completion(student_id FK, lesson_id FK, completed_at, PRIMARY KEY (student_id, lesson_id))
course_rating(student_id FK, course_id FK, stars TINYINT, created_at, PRIMARY KEY (student_id, course_id))
```

**Q1. Top 5 highest-rated courses.**

```sql
SELECT c.id, c.title, ROUND(AVG(r.stars), 2) AS avg_stars, COUNT(*) AS ratings
FROM course c
JOIN course_rating r ON r.course_id = c.id
GROUP BY c.id, c.title
HAVING COUNT(*) >= 10                -- stop a course with a single 5-star rating from topping the list
ORDER BY avg_stars DESC, ratings DESC
LIMIT 5;
```

:::tradeoff[Ranking by average rating: a minimum count or a weighted average]{level=mid}
Ranking courses by average rating puts a course with a single 5-star rating on top. A minimum number of ratings (`HAVING COUNT(*) >= 10`) is a product decision; real platforms often use a weighted (Bayesian) average to balance score against volume.
:::

**Q2. Top 5 students enrolled in the most courses.**

```sql
SELECT u.id, u.full_name, COUNT(*) AS courses
FROM app_user u
JOIN enrollment e ON e.student_id = u.id
WHERE u.role = 'STUDENT'
GROUP BY u.id, u.full_name
ORDER BY courses DESC
LIMIT 5;
```

`LIMIT 5` cuts arbitrarily if the 5th and 6th students are tied. To keep ties, use `DENSE_RANK() OVER (ORDER BY COUNT(*) DESC)` and filter `rank <= 5`.

**Q3. Top 5 courses with the most chapters and lessons.**

```sql
SELECT c.id, c.title,
       COUNT(DISTINCT ch.id) AS chapters,
       COUNT(l.id)           AS lessons
FROM course c
LEFT JOIN chapter ch ON ch.course_id = c.id
LEFT JOIN lesson  l  ON l.chapter_id = ch.id
GROUP BY c.id, c.title
ORDER BY lessons DESC, chapters DESC
LIMIT 5;
```

:::pitfall[Fan-out from joining down to a child table inflates COUNT]{level=mid}
The *fan-out* trap: when joining `course → chapter → lesson`, each chapter repeats once per lesson, so chapters must be counted with `COUNT(DISTINCT ch.id)`.
:::

**Q4. A student's 5 most recently completed lessons.**

```sql
SELECT l.id, l.title, c.title AS course, lc.completed_at
FROM lesson_completion lc
JOIN lesson  l  ON l.id = lc.lesson_id
JOIN chapter ch ON ch.id = l.chapter_id
JOIN course  c  ON c.id = ch.course_id
WHERE lc.student_id = :studentId
ORDER BY lc.completed_at DESC
LIMIT 5;
-- Suggested index: (student_id, completed_at), so the whole history isn't sorted
```

**Q5. For a specific course, how many lessons each student has completed in each chapter** (student name, course title, chapter title, completed count).

```sql
SELECT u.full_name, c.title AS course, ch.title AS chapter,
       COUNT(lc.lesson_id) AS completed_lessons
FROM enrollment e
JOIN app_user u ON u.id = e.student_id
JOIN course   c ON c.id = e.course_id
JOIN chapter ch ON ch.course_id = c.id
LEFT JOIN lesson l ON l.chapter_id = ch.id
LEFT JOIN lesson_completion lc ON lc.lesson_id = l.id AND lc.student_id = e.student_id
WHERE c.id = :courseId
GROUP BY u.id, u.full_name, c.title, ch.id, ch.title, ch.position
ORDER BY u.full_name, ch.position;
```

Starting from `enrollment` and LEFT JOINing down to completions means students who haven't started a chapter still show 0.

**Q6. Courses that have students with locked accounts, and who those students are.**

```sql
SELECT c.id AS course_id, c.title,
       COUNT(*) AS inactive_students,
       GROUP_CONCAT(u.username ORDER BY u.username) AS usernames
FROM enrollment e
JOIN app_user u ON u.id = e.student_id AND u.status = 'INACTIVE'
JOIN course   c ON c.id = e.course_id
GROUP BY c.id, c.title;
```

The original wording is a little ambiguous (and close to Q8); I read it as "group by course and list the locked students".

**Q7. Top 5 teachers currently teaching the most courses.**

```sql
SELECT u.id, u.full_name, COUNT(*) AS active_courses
FROM app_user u
JOIN course c ON c.teacher_id = u.id AND c.status = 'ACTIVE'
WHERE u.role = 'TEACHER'
GROUP BY u.id, u.full_name
ORDER BY active_courses DESC
LIMIT 5;
```

**Q8. Students with locked accounts who are enrolled in courses: username and course title.**

```sql
SELECT u.username, c.title AS course
FROM app_user u
JOIN enrollment e ON e.student_id = u.id
JOIN course     c ON c.id = e.course_id
WHERE u.status = 'INACTIVE'
ORDER BY u.username, c.title;
```

**Q9. Percentage of lessons completed by each student in each course.**

```sql
WITH course_size AS (
  SELECT ch.course_id, COUNT(l.id) AS total_lessons
  FROM chapter ch JOIN lesson l ON l.chapter_id = ch.id
  GROUP BY ch.course_id
),
done AS (
  SELECT lc.student_id, ch.course_id, COUNT(*) AS completed
  FROM lesson_completion lc
  JOIN lesson  l  ON l.id = lc.lesson_id
  JOIN chapter ch ON ch.id = l.chapter_id
  GROUP BY lc.student_id, ch.course_id
)
SELECT u.full_name, c.title,
       COALESCE(d.completed, 0) AS completed,
       cs.total_lessons,
       ROUND(100.0 * COALESCE(d.completed, 0) / NULLIF(cs.total_lessons, 0), 2) AS percent_done
FROM enrollment e
JOIN app_user u     ON u.id = e.student_id
JOIN course   c     ON c.id = e.course_id
LEFT JOIN course_size cs ON cs.course_id = e.course_id
LEFT JOIN done d    ON d.student_id = e.student_id AND d.course_id = e.course_id
ORDER BY c.title, percent_done DESC;
```

Computing totals and completions in two separate CTEs and joining them afterwards avoids the fan-out that would multiply the counts. `NULLIF(..., 0)` prevents division by zero for courses without lessons, and `100.0` forces decimal rather than integer division. In a real system, progress is usually stored (an `enrollment_progress` table updated whenever a lesson is completed) instead of being recomputed with a heavy query every time someone opens the page.

## Interview questions

### Junior

:::interview[When you override equals(), what else must you do, and why?]{level=junior}

Override `hashCode()` so that objects that are `equals` have the same hash code. `HashMap`/`HashSet` find the bucket by hashCode first and only then compare with equals; if two equal objects have different hashes, the map treats them as different keys. Records and Lombok's `@EqualsAndHashCode` generate both for you.
:::

:::interview[WHERE vs HAVING?]{level=junior}

WHERE filters individual rows before GROUP BY and can't use aggregate functions. HAVING filters groups after aggregation, so it can use `COUNT(*) >= 2`. If a filter can go in WHERE, put it there: fewer rows to group.
:::

:::interview[When do you use @PathVariable vs @RequestParam?]{level=junior}

PathVariable for the part of the path that identifies a resource (`/users/1`). RequestParam for the query string, usually filtering, sorting and pagination, optionally with defaults (`?page=2&size=20`).
:::

:::interview[Is Java pass-by-value or pass-by-reference?]{level=junior}

Always pass-by-value. For objects the value being copied is the reference, so a method can modify the object's contents, but reassigning the parameter to a new object isn't visible to the caller.
:::

### Mid

:::interview[Why does putting a right-table condition in WHERE break a LEFT JOIN?]{level=mid}

A LEFT JOIN keeps unmatched left rows by filling the right side with NULLs. WHERE runs after the join, and a condition such as `i.date_out = today` evaluates to unknown for NULL, so the row is dropped and the LEFT JOIN becomes an INNER JOIN. To keep unmatched rows (so they count as 0), put the condition in the ON clause.
:::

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

### Senior

:::interview[A recursive function passes its tests but crashes in production with StackOverflowError. What do you do?]{level=senior}

Usually the recursion depth grows with the real data size (a long list, a tree degenerated into a line, cyclic data with no stop condition). Java doesn't optimise tail calls, so the proper fix is to switch to a loop with an explicit stack or queue (`ArrayDeque`), or to change the algorithm so the depth is O(log n). Raising `-Xss` is only a band-aid. Also: test with production-sized data and detect cycles with a visited set.
:::

:::interview[When would you deliberately denormalise data?]{level=senior}

When an important read has to join many tables or re-aggregate constantly (course progress, comment counts, order totals), or when data must be frozen at a point in time (prices in an order, the shipping address). The conditions: you know the source of truth, you have a sync mechanism (same transaction, events, a reconciliation job), and the extra write cost or lag is acceptable.
:::

:::interview[A report query using DATE(created_at) = CURDATE() keeps getting slower. Why, and how do you fix it?]{level=senior}

Wrapping the column in a function makes the predicate non-sargable: MySQL can't use the B-tree index on `created_at` and has to scan everything, which gets slower as the table grows. Rewrite it as a range, `created_at >= CURDATE() AND created_at < CURDATE() + INTERVAL 1 DAY`, and confirm with `EXPLAIN`. A functional index (MySQL 8.0.13+) or an indexed generated column also works, but rewriting the condition is the simplest fix.
:::

## Useful phrases for interviews

- "Every recursive solution needs a base case and a step that makes the problem smaller."
- "Since the JVM doesn't do tail-call optimisation, I'd turn deep recursion into a loop with an explicit stack."
- "Java is strictly pass-by-value; for objects, what gets copied is the reference."
- "By default, equals is just reference equality, unless the class overrides it."
- "Filters on the right-hand table go in the ON clause, otherwise the LEFT JOIN silently becomes an INNER JOIN."
- "I'd rewrite that predicate as a date range so it stays sargable and can use the index."
- "Joining down to the child table fans out the rows, so I count distinct ids or aggregate in a CTE first."
- "The requirement is ambiguous here, so I'd confirm which average they mean before writing the query."
- "I go with constructor injection so dependencies are explicit and can be final."

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
