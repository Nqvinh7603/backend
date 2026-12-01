---
title: "How do you write a thread-safe singleton, how can it be broken, and how does Spring's singleton differ?"
level: mid
access: free
order: 320
subtopic: creational-patterns
tags: [singleton, creational-pattern, spring, concurrency]
posts: [tao-object-static-factory-builder-singleton, enum-trong-database-va-api]
related: [static-factory-vs-builder, java-static-vs-instance-members, java-clone-finalize-serialization, spring-bean-scopes-singleton-thread-safety]
quiz:
  question: "Which singleton style resists both reflection and a second instance via deserialization, with no extra code?"
  options:
    - "Double-checked locking with a `volatile` field"
    - "An enum singleton (`enum Config { INSTANCE }`)"
    - "A lazy holder class with a `static final` field"
    - "Marking the class as a Spring `@Component`"
  answer: 1
  why: "The JVM guarantees an enum resists reflection and serialization. Holder and double-checked locking are thread-safe but can still be broken those two ways; a Spring singleton is just one bean per container."
---

## Short answer

Three thread-safe ways: **enum singleton** (simplest, safest), **lazy holder class**, **double-checked locking** with a **`volatile`** field. **A Spring singleton** is **one bean per container**, not one instance per JVM.

```mermaid
flowchart TD
  G["getInstance"] --> C1["instance null?"]
  C1 -->|"No"| R["Return instance"]
  C1 -->|"Yes"| L["Enter synchronized"]
  L --> C2["Check again: still null?"]
  C2 -->|"Yes"| N["new, assign volatile field"]
  C2 -->|"No"| R
  N --> R
```

**3 points to say:**

1. Three ways: **enum** (simplest, safest), **lazy holder class** (the JVM initializes classes thread-safely), **double-checked locking + `volatile`**.
2. Singletons break via **reflection, serialization, multiple classloaders**; **enum resists the first two**.
3. **Spring singleton = one bean per container**, managed and injectable; Spring **does not make it thread-safe** for you.

## 1. What is a singleton, and why must the constructor be `private`?

A singleton guarantees a class has **exactly one instance** and one shared access point.
- **`private` constructor**: nobody outside can `new` it; only the class creates its own instance.
- **Use it when**: the object is expensive or must be shared as a single copy: config read once, an id generator, a registry, a connection pool.

## 2. Eager or lazy?

| Criterion | Eager (`static final`, created up front) | Lazy (created on first call) |
|---|---|---|
| Created | when the class is initialized | on the first `getInstance()` |
| Thread-safe | for free, thanks to the JVM | up to you (holder, DCL) |
| Constructor failure | becomes `ExceptionInInitializerError` | can be caught and handled |
| Fits when | light object, surely used | heavy object, may go unused |

A lazy `if (instance == null) instance = new ...` is **not thread-safe**: two threads both see `null` and create two instances.

## 3. Three thread-safe implementations?

```java
// 1. Enum: reflection- and serialization-proof for free
public enum IdGenerator { INSTANCE; public long next() { ... } }

// 2. Holder: lazy, no locking
public final class Config {
    private Config() {}
    private static class Holder { static final Config I = new Config(); }
    public static Config get() { return Holder.I; }
}

// 3. Double-checked locking: volatile is mandatory
private static volatile Registry instance;
static Registry get() {
    if (instance == null) synchronized (Registry.class) {
        if (instance == null) instance = new Registry();
    }
    return instance;
}
```

Without `volatile`, another thread may see a non-`null` reference **pointing to a half-constructed object** (because of reordering).

## 4. How are singletons broken, and how do you defend?

| Attack | Defense |
|---|---|
| Reflection `setAccessible(true)` calling the constructor | the constructor throws if an instance exists; the JVM forbids it for enums |
| Serialize then deserialize | `readResolve()` returns the instance; enums handle it automatically |
| `clone()` | don't implement `Cloneable` |
| Multiple classloaders | hard to prevent; one copy per classloader |

Enum downsides: not lazy, can't extend another class, and still global state that's hard to swap in tests.

## 5. How is a Spring singleton different?

A Spring singleton is **one instance per bean definition per `ApplicationContext`**, not one per JVM: two bean definitions of the same class give two instances. It is injected through the constructor, so tests can swap in a mock. It is shared across threads, so it must be stateless; details are in [What bean scopes does Spring have, and is a singleton thread-safe](/en/interview/spring-boot/spring-bean-scopes-singleton-thread-safety/).

## Follow-up questions

- **Should you write your own singletons in a Spring app?** Rarely; let the container manage them.
- **Why is the singleton called an anti-pattern?** Global state, hidden coupling, hard testing, an SRP violation (it manages its own lifecycle).
- **Why is the holder class thread-safe?** The JVM synchronizes class initialization (JLS 12.4.2); `volatile` provides the happens-before needed by double-checked locking.
- **Trap:** "Spring singletons are thread-safe." Spring only guarantees one instance; thread safety is your job.
