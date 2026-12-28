---
title: "Inside the JVM: runtime memory areas, class loading and ClassLoaders"
description: "Every redeploy on Tomcat leaves 80 MB behind that nobody cleans up, and the sixth one runs out of metaspace. To find who is holding it, you need to know what lives where in memory, how classes are loaded, and why two classes with the same name can be two different types."
date: 2026-11-19
area: java-core
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [jvm, classloader, metaspace, bytecode, class-loading]
---

:::summary
Local variables live on each thread's stack, objects and the values of `static` fields live on the heap, and class descriptions live in metaspace. A class is identified by its name plus the ClassLoader that loaded it. An old ClassLoader is only cleaned up when nothing points to it any more, so one thread you forgot to stop is enough to keep the whole old app around.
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

The team runs an app on Tomcat and redeploys it without restarting the server. Each time, memory grows by about 80 MB and stays there. On the sixth redeploy the whole server stops with `OutOfMemoryError: Metaspace`. Somebody raises `-Xmx`, and it dies the same way the next time.

`-Xmx` only sizes the heap, and what filled up is somewhere else. To know what to fix, first look at what lives where.

## Where each thing lives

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
```

Every thread has its own stack. Calling `open` adds a frame holding its local variables, and the frame goes away when the method returns. Endless recursion fills the stack and throws a `StackOverflowError`. On Linux x64 each stack gets 1 MB by default.

All objects live on the heap, which every thread shares. `static` fields do too: since JDK 8 their values sit inside the `Booking.class` object, and that object is on the heap. So a `static Map` that keeps growing fills the heap.

Metaspace holds the descriptions: which methods and fields a class has, and its bytecode. The number of classes in an ordinary app barely changes after startup, so metaspace stays level too. If it keeps rising, classes are being loaded and never cleaned up. Redeploying is one way to make that happen.

## Classes load late and initialise once

The JVM doesn't load every class at startup. A class is initialised only when someone really uses it for the first time, with `new` or a call to a `static` method. That is when the `static` assignments and the `static { }` block run, exactly once, and the JVM takes care of two threads arriving together.

Don't put anything fragile in there. If initialisation throws, the class is marked as broken for good and the JVM won't try again. The first call shows an `ExceptionInInitializerError` with its cause. From the second call on, all you get is `NoClassDefFoundError: Could not initialize class`, which sounds like a missing jar, and people have spent whole mornings looking for that jar. Find the first failure in the log.

When something really is missing, there are two similar messages. `ClassNotFoundException` means the code went looking for a class by name and didn't find it. `NoClassDefFoundError` without the word "initialize" means the class was there at compile time and isn't there at runtime, often because of a jar with `provided` scope.

## Order can't be cast to Order

The same week, a plugin reports `class com.shop.Order cannot be cast to class com.shop.Order`. Read it twice and it is still the same name.

What loads classes is called a ClassLoader, and a JVM has several, arranged in a tree. When a class is needed, a loader asks its parent first and only searches for itself if the parent has nothing. That is why there is one `java.lang.String` in the whole JVM and your app can't replace it. Tomcat and plugin systems add a separate loader per app so that two apps can use different versions of a library, and this loader looks inside the app first.

To the JVM, a class's identity is its name together with the loader that loaded it. If the same `Order.class` sits both in the app and in the server's shared folder, it can be loaded twice and become two unrelated types. Run with `-Xlog:class+load` to see which jar each class came from, then remove one of the copies.

## Who is still holding the old app

Back to Tomcat. Redeploying means dropping the old loader and creating a new one. The old loader and all of its classes are cleaned up only when nothing points to anything inside. One leftover path is enough:

```java
static final ThreadLocal<PriceFormatter> FMT = ThreadLocal.withInitial(PriceFormatter::new);   // an app class
// Tomcat's threads survive redeploys -> hold PriceFormatter -> hold the old loader -> metaspace never shrinks
// Fix: FMT.remove() in each request's finally
```

`PriceFormatter` is just one small object. But every object knows its class, the class knows its loader, and the loader holds every class in the app. So 80 MB stays behind.

To find the culprit, run `jcmd <pid> VM.classloader_stats` after a few redeploys. Several webapp loaders alive at once confirms it. Then take a heap dump, open it in Eclipse MAT, pick an old loader and look at Path to GC Roots. Besides `ThreadLocal`, the usual finds are threads the app started and never stopped, and JDBC drivers still registered in `DriverManager`.

Given the choice, I drop this style of redeploy altogether and start a new container each time. When the old process dies there is nothing left to leak.

The post on [garbage collectors](https://steelreed.com/en/posts/garbage-collector-g1-zgc-va-oom/) says more about GC roots and reading heap dumps.

## Exercises

### Exercise 1: Is a jar missing

Production log, first call to `PricingRules`: `ExceptionInInitializerError`, caused by `NumberFormatException: For input string: ""`. Every later call: `NoClassDefFoundError: Could not initialize class PricingRules`. An AI reads the later line and suggests adding the missing jar to the classpath. What do you answer, and where is the fix?

::::deep[Solution to Exercise 1]
No jar is missing. The class is there, but its initialisation once threw, so the JVM won't let anyone use it. The very first line shows what broke, something like `static final int MAX = Integer.parseInt(System.getenv("PRICING_MAX"))` with an empty environment variable.

Fill in the variable, restart, and it works. To hear about it sooner next time, move the value into `@ConfigurationProperties` with `@Validated`: if it is missing, the app refuses to start and says so clearly, before the first customer finds out.
::::

### Exercise 2: Six loaders alive

`VM.classloader_stats` shows 6 `ParallelWebappClassLoader`s. In the heap dump, an old loader is held by `Thread "pool-3-thread-1"` through a `ThreadLocal`. What does the thread's name tell you, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
`pool-3-thread-1` is the default name you get from `Executors.new...`, while Tomcat's own threads are called `http-nio-...`. So the app created an executor and didn't shut it down when it was undeployed. The thread lives on, holds an object from the old app, and drags the loader along.

In the first 15 minutes, restart Tomcat completely to get the metaspace back.

The real fix is to shut the executor down in `@PreDestroy`, or declare it as a bean so that Spring does it. Add `ThreadLocal.remove()` in a `finally`. And give the pool a name, so the next dump tells you at once whose thread it is.
::::

## Useful phrases for interviews

- "Objects live on the **heap**, frames live on each thread's **stack**, and class metadata lives in **metaspace**, which is native memory."
- "Since Java 8, **static fields are stored in the class mirror** on the heap, so a big static map is a heap problem."
- "Class initialization is **lazy and thread-safe**; the JVM runs `<clinit>` once under a lock."
- "Custom loaders should **override findClass, not loadClass**, to keep parent delegation."
- "A class's identity is its **name plus its defining loader**, which explains `X cannot be cast to X`."
- "Metaspace growing on every redeploy usually means a **classloader leak**, often a thread that was never stopped."
- "The JIT compiles **hot methods** and can **deoptimize** when its assumptions stop holding."
- "I look at **RSS and NMT**, not just `-Xmx`, when sizing a container."
