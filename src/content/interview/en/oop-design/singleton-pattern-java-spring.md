---
title: "How do you write a thread-safe singleton, how can it be broken, and how does Spring's singleton differ?"
level: mid
access: free
order: 160
tags: [singleton, creational-pattern, spring, concurrency]
posts: [tao-object-static-factory-builder-singleton, enum-trong-database-va-api]
related: [static-factory-vs-builder, java-static-vs-instance-members, java-clone-finalize-serialization]
---

## Short answer

Three common approaches: **an enum singleton** (simplest and safest), **a lazy holder class** (relying on thread-safe class initialization by the JVM), and **double-checked locking** with a **`volatile`** field. Singletons can be broken with **reflection, serialization and multiple classloaders**; an enum resists the first two. **A Spring singleton** means **"one bean per container"**, managed and injected by the container, not "one instance per JVM".

## 1. Three thread-safe implementations?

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

## 2. How are singletons broken, and how do you defend?

| Attack | Defense |
|---|---|
| Reflection `setAccessible(true)` calling the constructor | the constructor throws if an instance exists; the JVM forbids it for enums |
| Serialize then deserialize | `readResolve()` returns the instance; enums handle it automatically |
| `clone()` | don't implement `Cloneable` |
| Multiple classloaders | hard to prevent; one copy per classloader |

Enum downsides: not lazy, can't extend another class, and still global state that's hard to swap in tests.

## 3. How is a Spring singleton different?

| Criterion | Singleton pattern | Spring singleton |
|---|---|---|
| Scope | one instance per JVM (per classloader) | one instance per bean definition per `ApplicationContext` |
| Two definitions of the same class | not applicable | two instances |
| How you get it | a hard-wired `getInstance()` | constructor injection |
| Swapping in tests | hard | easy, replace with a mock |

It's shared across threads, so **singleton beans must be stateless or have thread-safe state**.

## Summary

- Enum, holder, double-checked locking + `volatile`.
- Enums resist reflection and serialization.
- Spring singleton = one bean per container, injectable.
- Spring doesn't handle thread safety for you.

## Follow-up questions

- **Should you write your own singletons in a Spring app?** Rarely; let the container manage them.
- **Why is the singleton called an anti-pattern?** Global state, hidden coupling, hard testing, an SRP violation (it manages its own lifecycle).
- **Why is the holder class thread-safe?** The JVM synchronizes class initialization (JLS 12.4.2); `volatile` provides the happens-before needed by double-checked locking.
- **Trap:** "Spring singletons are thread-safe." Spring only guarantees one instance; thread safety is your job.
