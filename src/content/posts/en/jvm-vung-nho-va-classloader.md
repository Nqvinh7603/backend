---
title: "Inside the JVM: runtime memory areas, class loading and ClassLoaders"
description: "Where a running Java program lives in memory: heap, stack, metaspace, PC register, code cache; how classes are loaded, linked and initialized; the ClassLoader tree, parent delegation, why the same class name can be two different types, and ClassLoader leaks."
date: 2026-11-19
area: java-core
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [jvm, classloader, metaspace, bytecode, class-loading]
---

:::summary
```mermaid
flowchart LR
  CLS[".class bytecode"] --> CL["ClassLoader: load, link, init"]
  CL --> META["Metaspace: class metadata"]
  CL --> MIRROR["Class object on the heap: static fields"]
  META --> T["Each thread: PC + stack frames"]
  T --> HEAP["Heap: objects, arrays"]
```

- Per thread: PC register, JVM stack, native stack. Shared: heap, metaspace, code cache.
- Objects and arrays live on the heap; locals in frames; `static` field values in the `Class` object on the **heap** (since JDK 8).
- A class goes through loading, linking and initialization (`<clinit>`) on its first real use, exactly once.
- Three loaders (bootstrap, platform, application) ask their parent first; a class is identified by **name + the loader that defined it**.
- Static maps, `ThreadLocal`s and unstopped threads holding classes from a child loader make metaspace grow on every redeploy.

**Read on if:** you've hit `ClassCastException: Cannot cast X to X`, a `Metaspace` OOM after a few redeploys, or `NoClassDefFoundError` at runtime.
:::

::::sheet
### Runtime memory areas
Each thread owns a **PC register** (which instruction it is on) and a **stack**; all threads share the **heap**, metaspace and the code cache.

| Area | Holds | When full |
| --- | --- | --- |
| Stack (per thread) | frames: locals, operands | `StackOverflowError` |
| Heap (shared) | objects, arrays, `Class` objects | `Java heap space` |
| Metaspace (native) | class metadata, bytecode | `OOM: Metaspace` |
| Code cache | JIT-compiled native code | JIT stops, app slows down |

### Where static fields live
Since JDK 8 PermGen is gone: static field **values** live in the `Class` object (the class mirror) on the **heap**; metaspace only holds metadata.

```java
class Booking {
  static int created;   // in Booking.class, heap
  final String code;    // in the Booking object, heap
  void f() {
    int n = 1;          // in the frame, stack
  }
}
```

### A class's life cycle
Classes load **lazily**. `<clinit>` (static assignments and `static {}` blocks) runs only on the first real use, exactly once, under a JVM lock.

```mermaid
flowchart TD
  L["Loading: read bytes, create Class"] --> V["Verify: valid bytecode"]
  V --> P["Prepare: static = 0/null"]
  P --> R["Resolve: name → address"]
  R --> I["Initialize: run clinit"]
```

### The ClassLoader tree
**Parent delegation**: ask the parent first, load it yourself only if the parent can't. That keeps `java.lang.String` the JDK's copy, and only one copy.

```mermaid
flowchart TD
  C["Custom loader: Tomcat, Spring Boot"] --> A["Application: classpath"]
  A --> P["Platform: java.sql, java.xml"]
  P --> B["Bootstrap: java.base"]
```

### Reading class-loading errors
A class is identified by **its name plus the loader that defined it**. Two loaders loading the same `.class` file produce two different types.

| Error | Usual cause |
| --- | --- |
| `X cannot be cast to X` | Two loaders loaded the same class |
| `ClassNotFoundException` | Loading by name, nothing found |
| `NoClassDefFoundError` | Jar missing at runtime, or `<clinit>` failed |

### ClassLoader leaks on redeploy
A loader is unloaded only when **nothing** still points at a class or object it loaded. One leftover reference and metaspace grows on every redeploy.

- App threads or thread pools never stopped
- A `ThreadLocal` on a server thread
- A JDBC driver still registered in `DriverManager`
- Check: `jcmd <pid> VM.classloader_stats`, a heap dump

### Remember
- Per thread: PC, stack. Shared: heap, metaspace, code cache.
- A growing static collection fills the heap, not metaspace.
- Reading a `static final` constant doesn't initialize the class.
- Custom loader: override `findClass`, not `loadClass`.
### Interview points
- How does the JVM split memory? → Per thread: PC, stack; shared: heap, metaspace, code cache.
- Why parent delegation? → Core classes exist once and can't be replaced.
- `Order cannot be cast to Order`? → Two different ClassLoaders loaded the class.
### Common mistakes
- Saying "statics live in the method area": that's the pre-JDK 8 model.
- Letting `<clinit>` read files or open connections; failures become `NoClassDefFoundError`.
- Sizing the container memory limit by `-Xmx` alone, forgetting metaspace and stacks.
::::

## 1. The problem

An app on Tomcat gains about **80 MB** of metaspace on every hot redeploy; on the 6th it dies with `OutOfMemoryError: Metaspace`. The same week a plugin reports `ClassCastException: class com.shop.Order cannot be cast to class com.shop.Order`: same name, different loader.

## 2. Key idea

| Area | Per thread or shared | Holds | Error when full |
| --- | --- | --- | --- |
| JVM stack | per thread | frames: locals, operand stack | `StackOverflowError` (default `-Xss` 1 MB on Linux x64) |
| Heap | shared | objects, arrays, `Class` objects, string pool | `Java heap space` |
| Metaspace | shared | class metadata: methods, fields, bytecode | `Metaspace` |

PermGen was removed in JDK 8. A growing `static Map` fills the **heap**; metaspace only fills with too many classes (dynamically generated proxies, loaders leaking on redeploy).

Classes load lazily and initialise on first real use (`new`, calling a `static` method). The JVM holds a lock while running `<clinit>`, so class initialisation is thread-safe out of the box. If `<clinit>` throws, the class is broken for good in that loader.

### 2.1 Loaders and common errors

Each loader asks its parent before looking itself (**parent delegation**). Tomcat and plugin systems have their own loaders, sometimes looking locally first.

| Error | When | Usually caused by |
| --- | --- | --- |
| `ClassNotFoundException` | loading by name (`Class.forName`) finds nothing | a missing jar, a wrong name, the wrong loader |
| `NoClassDefFoundError` | the class existed at compile time but can't load at runtime | a `provided`-scope jar, or a `<clinit>` that once threw |
| `ClassCastException: X to X` | same name, defined by two loaders | a jar duplicated in the app and a shared folder |
| `Metaspace` OOM after redeploy | old loaders aren't collected | static maps, `ThreadLocal`, unstopped threads, unregistered JDBC drivers |

A loader and all its classes are collected only when **nothing** references any class it defined.

## 3. In Java

Where things live, and a common loader leak.

```java
public class Booking {
    static int created = 0;                 // value lives in the Booking.class object (heap)
    private final String code;              // instance field: in the Booking object (heap)

    static Booking open(String code) {
        int len = code.length();            // local: in the frame on the stack
        return new Booking(code);           // reference in the frame, object on the heap
    }
    Booking(String code) { this.code = code; created++; }
}

// Leaking a loader on redeploy: a long-lived thread holds the app's classes
static final ThreadLocal<PriceFormatter> FMT = ThreadLocal.withInitial(PriceFormatter::new);   // PriceFormatter: an app class
// Tomcat's threads survive redeploys -> hold PriceFormatter -> hold the old loader -> metaspace never shrinks
// Fix: FMT.remove() in each request's finally, or don't put app classes in ThreadLocals
```

See which jar a class came from with `-Xlog:class+load`. Other languages: .NET has `AssemblyLoadContext` with the same unloading problem; Node.js caches modules by path.

::::deep[Finding leaked loaders and reading bytecode]
- After a few redeploys, `jcmd <pid> VM.classloader_stats` shows how many loaders exist and each one's metaspace. Heap dump → MAT → find the old `WebappClassLoader` → Path to GC Roots to see who holds it.
- Usual culprits: a `static` map in a JDK or shared-library class holding app objects, `ThreadLocal`s on the server's thread pool, app-created threads not stopped on undeploy, JDBC drivers self-registering with `DriverManager`.
- A method's bytecode has offsets on the left, exactly what the PC holds; jumps (`if_icmple`, `goto`) just assign the PC. `this` is local slot 0 of an instance method.
- The JIT's **escape analysis** can skip allocating objects that don't escape a method: "objects always live on the heap" is true semantically, not always in the implementation. Remember that when reading benchmarks.
- Real RSS also includes OS thread stacks, direct buffers and GC structures: see [virtual memory and the JVM in containers](/en/posts/bo-nho-ao-page-cache-va-jvm).
::::

## 4. Working with AI

**Hand to AI:** reading `-Xlog:class+load` to say which jar a class came from, reading `mvn dependency:tree` for duplicate jars, explaining `javap` bytecode.

**Check in AI-written code:**

- [ ] No unbounded `static` map holding per-request objects.
- [ ] Every `ThreadLocal.set` has a `remove()` in `finally`.
- [ ] Threads and executors created by the app are stopped on shutdown.
- [ ] No jar duplicated across two loader levels (the app and the server's shared folder).

## 5. Exercises

### Exercise 1: Read a `NoClassDefFoundError`

Production logs: the first call to `PricingRules` shows `ExceptionInInitializerError` caused by `NumberFormatException: For input string: ""`; every later call shows `NoClassDefFoundError: Could not initialize class PricingRules`. The AI suggests "add the missing jar to the classpath". Do you agree?

::::deep[Solution to Exercise 1]
No. No jar is missing: `NoClassDefFoundError: Could not initialize class` means `PricingRules`'s `<clinit>` once threw, and the class is permanently broken in that loader. The root is the first line: `static final int MAX = Integer.parseInt(System.getenv("PRICING_MAX"))` with an empty environment variable.

Fix: validate configuration at startup with a clear message (Spring `@ConfigurationProperties` + `@Validated`), not by parsing in `static`. To find the root cause, always look for the **first** occurrence in the log.
::::

### Exercise 2: Read a metaspace-after-redeploy incident

On every Tomcat redeploy metaspace grows 80 MB and never shrinks. `VM.classloader_stats` shows 6 `ParallelWebappClassLoader`s. A heap dump shows the old loader held by `Thread "pool-3-thread-1"` through a `ThreadLocal`. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** the app created a `pool-3` executor and never shut it down on undeploy; its thread lives on, holding a `ThreadLocal` with an app object, so the old loader and all its classes can't be collected.
- **15 minutes:** restart Tomcat fully (instead of redeploying) to free metaspace.
- **Root fix:** shut the executor down in `@PreDestroy`, or use a Spring-managed bean; `ThreadLocal.remove()` in `finally`. Better still: deploy as a fresh container instead of hot redeploying.
::::

## Summary

- Stacks are per thread; heap, metaspace and code cache are shared.
- `static` field values live on the heap; metaspace holds class metadata.
- `<clinit>` runs once and is thread-safe; if it throws, the class is broken for good.
- A class is identified by name + loader; same name, different loader means different types.
- A loader is collected only when nothing references its classes.

Read more: [Garbage collectors: G1, ZGC and OutOfMemoryError](/en/posts/garbage-collector-g1-zgc-va-oom).

## Useful phrases for interviews

- "Objects live on the **heap**, frames live on each thread's **stack**, and class metadata lives in **metaspace**, which is native memory."
- "Since Java 8, **static fields are stored in the class mirror** on the heap, so a big static map is a heap problem."
- "Class initialization is **lazy and thread-safe**; the JVM runs `<clinit>` once under a lock."
- "Custom loaders should **override findClass, not loadClass**, to keep parent delegation."
- "A class's identity is its **name plus its defining loader**, which explains `X cannot be cast to X`."
- "Metaspace growing on every redeploy usually means a **classloader leak**, often a thread that was never stopped."
- "The JIT compiles **hot methods** and can **deoptimize** when its assumptions stop holding."
- "I look at **RSS and NMT**, not just `-Xmx`, when sizing a container."

---

Self-compiled notes from official documentation and hands-on practice.
