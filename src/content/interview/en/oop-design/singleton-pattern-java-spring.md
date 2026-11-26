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

Three common ways: the enum singleton (simplest and safest), the lazy holder class (relying on the JVM's thread-safe class initialization), and double-checked locking with a `volatile` field. A singleton can be broken via reflection, serialization and multiple classloaders; an enum defends against the first two. Spring's singleton means "one bean per container", managed and injected by the container — not "one instance per JVM" like the pattern.

## Deep dive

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
Without `volatile`, another thread may see a non-null reference to an object that isn't fully constructed yet (due to reordering).

### Breaking a singleton and defenses
| Attack | Defense |
|---|---|
| Reflection `setAccessible(true)` on the constructor | Throw if an instance exists; the JVM forbids it for enums |
| Serialize then deserialize | `readResolve()` returns the instance; enums handle it |
| `clone()` | Don't implement `Cloneable` |
| Multiple classloaders | Hard to defend; one copy per classloader |

Enum downsides: not lazy, can't extend another class, and still global state that's hard to replace in tests.

### Spring singleton
One instance per bean definition per `ApplicationContext`; two bean definitions of the same class give two instances. Beans are injected via constructors, so tests can swap in mocks — a big win over hard-wired `getInstance()` calls. Since singletons are shared across threads, they must be stateless or hold thread-safe state.

## Tips & follow-ups

- In modern Spring apps you rarely hand-write singletons; let the container manage them.
- Common follow-up: why is singleton called an anti-pattern? Global state, hidden coupling, hard to test, SRP violation (it manages its own lifecycle).
- Senior angle: explain `volatile`'s happens-before and why class initialization is thread-safe (JLS 12.4.2).
- **Common misconception:** "Spring singletons are thread-safe." Spring only guarantees one instance; thread safety is your job.
