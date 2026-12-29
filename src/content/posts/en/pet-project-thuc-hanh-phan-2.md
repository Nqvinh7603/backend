---
title: "Judgment drills for backend interviews: Java Core, Spring Boot and the web"
description: "Giving the right definition in five seconds and then going silent at the next question is very common in interviews. This post practises what comes next: when does this break, how would you know, and what do you choose."
date: 2026-11-17
area: java-core
level: junior
access: pro
kind: practice
series: backend-fundamentals
tags: [pass-by-value, equals-hashcode, abstract-class-vs-interface, constructor-injection, https]
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · [2. APIs and overbooking](/en/posts/pet-project-api-va-trien-khai) · **3. Interview review** · [4. Recursion and sorting](/en/posts/bai-tap-de-quy-va-sap-xep) · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · [6. SQL on the E-Learning database](/en/posts/bai-tap-sql-e-learning)

:::summary
Interviewers open with a definition, but the points are in what they ask next: when does it break, and what do you do about it. For each fundamental, have one example that makes it fail and one default choice, with the case where you would change it. When you talk about a project, only use numbers you measured yourself.
:::

::::sheet
### JDK vs JRE vs JVM
The JVM runs bytecode, the JRE is the JVM plus the standard library, and the JDK is the JRE plus tools to write and build. Since Java 11 Oracle ships only the JDK. Temurin still publishes JRE builds, and you can build your own runtime with `jlink`.

```mermaid
flowchart TD
  subgraph JDK["JDK: javac, jar, jshell"]
    subgraph JRE["JRE: standard library"]
      V["JVM: class loader, JIT, GC"]
    end
  end
```

### Comparing objects with == and equals()
On references, `==` checks whether both point to the same object. `equals()` does the same unless the class overrides it to compare content.

```java
String a = new String("hi"), b = new String("hi");
a == b;        // false: two objects
a.equals(b);   // true: String overrides it
Integer p = 128, q = 128;
p == q;        // false: outside cache -128..127
```

### Overloading, overriding and pass-by-value
An **overload** is picked at compile time by declared type, and an **override** at run time by the actual type. Java is always **pass-by-value**, and for objects the value copied is the reference.

| Question | Short answer |
| --- | --- |
| `Object o = "hi"; print(o)` | calls `print(Object)` |
| Can an override change the return type? | yes, to a subtype |
| Reassign the parameter to a new object? | the caller's variable is unchanged |

### Choosing interfaces, ArrayList and constructor injection
Have a default choice ready and change it only for a concrete reason.

- Use interfaces for contracts, abstract classes for shared state
- Use `ArrayList`, or `ArrayDeque` when working at both ends
- Constructor injection allows `final` fields and tests with `new`
- Path variables identify, query params filter

### HTTPS, HTTP methods and presenting your project
HTTPS is HTTP over **TLS**, which encrypts data, detects changes and authenticates the server. When you present a project, focus on one problem you solved and the result you measured.

| Method | Safe | Idempotent |
| --- | --- | --- |
| GET | yes | yes |
| PUT, DELETE | no | yes |
| POST | no | no |

### Remember
- Override `equals` and you must override `hashCode`.
- Having getters and setters on every field isn't encapsulation.
- Always compare wrappers with `equals`, never `==`.
- Only put numbers on your CV that you measured yourself.
### Interview points
- Is Java pass-by-value or by reference? → Always by value; for objects, the reference is copied.
- Why use constructor injection? → Dependencies are `final` and never missing.
- ArrayList or LinkedList? → Almost always ArrayList, thanks to cache locality.
### Common mistakes
- Explaining pass-by-value with "Java has no pointers".
- Saying overrides need the same return type, forgetting covariant returns.
- Writing "p95 < 200 ms" without being able to explain how you measured it.
::::

"Is POST idempotent?" You answer at once: no, calling it twice creates two records. Correct, and it took five seconds.

The interviewer goes on: "Our gateway just turned on retries after a 2-second timeout. Now 1.8% of bookings are duplicated. What do you do?" Many people stop here, although their first answer already held nearly everything they need.

## Answering a definition question with a failure and a fix

Anyone who has studied can give the definition, so it doesn't set you apart. Interviewers want to know that you have met a related bug, or at least thought about one. Try the answer again:

> "POST isn't idempotent, so it gets dangerous when something resends automatically. The first request may well have finished; only its answer came late. I'd look for pairs of identical bookings about 2 seconds apart to confirm it. Right away I'd turn off retries for POST, and after that add an idempotency key."

It is still about half a minute, and it names the failure, a way to confirm it, what to do now and what to do later. Exercise 2 below goes through this case with the numbers.

If you study this way, each concept only needs one extra thing to remember: an example that makes it fail. If `equals` doesn't come with `hashCode`, a `HashSet` holds two equal elements. A `final` variable still lets you change the object inside. If you remember the example, the definition is easy to recall.

## Java pass-by-value and how overloads are chosen

"Is Java pass by value or pass by reference" confuses people because they memorise the wording. The code is clearer:

```java
static void print(Object o) { System.out.println("Object"); }
static void print(String s) { System.out.println("String"); }
Object o = "hello";
print(o);            // "Object": overloads pick by DECLARED type, at compile time

static void rename(List<String> names)  { names.add("B"); }            // changes the shared object
static void replace(List<String> names) { names = new ArrayList<>(); } // only changes the copy
List<String> names = new ArrayList<>(List.of("A"));
rename(names); replace(names);
System.out.println(names);                      // [A, B]
```

Look at the lower part first. The method gets a copy of the reference, and that copy still points to the same `List`. When `rename` adds an element, the caller sees it. `replace` only assigns a new list to its own copy, so the caller's `names` still points to the old list. So Java always passes by value, and for objects the value being copied is the reference.

The upper part is about overloading. The object `o` points to is a `String`, but the compiler only sees that it was declared as `Object`, so it picks the `Object` version. Overriding works the other way, chosen at runtime by the actual type. The follow-up is usually "so can a static method be overridden", and the answer is no, because it is also chosen at compile time.

## Comparing ArrayList, interfaces and constructor injection

"ArrayList or LinkedList", "interface or abstract class", "constructor or field injection". When you get a comparison like this, don't just list pros and cons. Say what you choose, then say when you would change.

For lists I use `ArrayList`, and only move to `ArrayDeque` when adding and removing at both ends. For a contract between classes I use an interface, and move to an abstract class when the subclasses share state and share the same steps. In Spring I pass dependencies through the constructor, because the fields can be `final` and a test only needs `new`. A setter is for a dependency that is truly optional.

The "when I'd change" part shows that you have really used it. If you can't come up with one, that is where to study more.

## Presenting your project and CV numbers in an interview

Give the name and your role quickly, then go straight to one problem: what happened, what you tried, what you chose in the end, and the result. For the booking project in this series, the story worth telling is [20 threads fighting over one room](https://steelreed.com/en/posts/pet-project-api-va-trien-khai/).

For any number on your CV, have the answer to "measured with what" ready. "p95 under 200 ms" without the tool, the load and the number of rows is worse than leaving it out. It is fine to have an AI draft your answers, but the numbers have to be yours. I find AI more useful as an interviewer who digs deeper: paste in your CV and tell it to keep asking "and then what" until you can't answer.

## Exercises

### Exercise 1: Changing int to Integer in a refactor

The AI changed `int qty` to `Integer qty` to allow null, with the note "just a refactor, behaviour unchanged". The tests use quantities 2 and 5 and are still green. Find the bug, name a test, then fix it.

```java
record Line(String sku, Integer qty) {}
boolean sameQuantity(Line ordered, Line shipped) {
    return ordered.qty() == shipped.qty();
}
```

::::deep[Solution to Exercise 1]
With `Integer`, `==` asks whether both sides are the same object. Java keeps ready-made objects from -128 to 127 and reuses them, so 2 and 5 still work. From 128 up, each one is a new object, and an order of 128 pieces is treated as a short delivery.

Test with 127, 128, 1000 and `null`. Change it to `Objects.equals(ordered.qty(), shipped.qty())`. The limit of 127 can even be moved with the `-XX:AutoBoxCacheMax` flag, so the same test may pass on one machine and fail on another.
::::

### Exercise 2: Duplicate bookings after the gateway enables retries

After the gateway turned on retries (2-second timeout, 1 retry), one hour has 12,400 `POST /bookings`, 3.1% timeouts, and 220 duplicates: same guest, same room, same dates, about 2 seconds apart. The app's log shows no errors. What happened, what do you do in the first 15 minutes, and what is the real fix?

::::deep[Solution to Exercise 2]
The first request took more than 2 seconds but still finished. The gateway doesn't know that, sends it again, and the app creates a second booking. The log shows no errors because to the app both succeeded. The 2-second gap matching the timeout is the evidence.

In the first 15 minutes, turn off retries for `POST` at the gateway and leave them on for `GET`. Pull the list of 220 bookings, cancel or refund the extra ones, and tell customer support before the customers call.

After that, the client sends an `Idempotency-Key` for each click, the server stores it under `UNIQUE (user_id, idempotency_key)`, and returns the old booking when it sees the key again. Only then turn retries back on. One thing is easy to forget: find out why 3.1% of requests take more than 2 seconds.
::::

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
