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
Each thread has its own stack and a PC register that records the current instruction. All threads share the heap, metaspace and the code cache.

| Area | Holds | When full |
| --- | --- | --- |
| Stack (per thread) | frames: locals, operands | `StackOverflowError` |
| Heap (shared) | objects, arrays, `Class` objects | `Java heap space` |
| Metaspace (native) | class metadata, bytecode | `OOM: Metaspace` |
| Code cache | JIT-compiled native code | JIT stops, app slows down |

### Static fields live on the heap
PermGen is gone since JDK 8. The value of a `static` field lives in the `Class` object on the heap, and **metaspace** only holds the class description.

```java
class Booking {
  static int created;   // in Booking.class, heap
  final String code;    // in the Booking object, heap
  void f() {
    int n = 1;          // in the frame, stack
  }
}
```

### Class loading and initialisation steps
The JVM initialises a class only on first use. That is when `<clinit>` (static assignments and `static {}` blocks) runs, exactly once, under a JVM lock.

```mermaid
flowchart TD
  L["Loading: read bytes, create Class"] --> V["Verify: valid bytecode"]
  V --> P["Prepare: static = 0/null"]
  P --> R["Resolve: name → address"]
  R --> I["Initialize: run clinit"]
```

### The ClassLoader tree and parent delegation
With **parent delegation**, a loader asks its parent first and loads the class itself only if the parent can't. So the whole JVM has one `java.lang.String`.

```mermaid
flowchart TD
  C["Custom loader: Tomcat, Spring Boot"] --> A["Application: classpath"]
  A --> P["Platform: java.sql, java.xml"]
  P --> B["Bootstrap: java.base"]
```

### Common class-loading errors
The JVM identifies a class by its name and the loader that defined it. Two loaders loading the same `.class` file produce two different types.

| Error | Usual cause |
| --- | --- |
| `X cannot be cast to X` | Two loaders loaded the same class |
| `ClassNotFoundException` | Code loads a class by name and it isn't found |
| `NoClassDefFoundError` | Jar missing at runtime, or `<clinit>` failed |

### ClassLoader leaks on redeploy
A **ClassLoader leak** happens when something still references a class or object of the old app. The old loader stays, so metaspace grows on every redeploy.

- The app never stops its threads or thread pools
- A `ThreadLocal` still has a value on a server thread
- A JDBC driver is still registered in `DriverManager`
- Check with `jcmd <pid> VM.classloader_stats` and a heap dump

### Remember
- Each thread has its own stack; the heap and metaspace are shared.
- A `static Map` that keeps growing fills the heap.
- Reading a compile-time constant doesn't initialise the class.
- In a custom loader, override `findClass` and leave `loadClass` alone.
### Interview points
- How does the JVM split memory? → Each thread has a PC and a stack; the heap, metaspace and code cache are shared.
- Why parent delegation? → JDK classes exist once and the app can't replace them.
- Why `Order cannot be cast to Order`? → Two ClassLoaders loaded the same class.
### Common mistakes
- Saying `static` field values live in metaspace, when they are on the heap.
- Reading files in `<clinit>`; one failure makes the class unusable.
- Setting the container memory limit from `-Xmx` and forgetting metaspace and stacks.
::::

The team runs an app on Tomcat and redeploys it without restarting the server. Each time, memory grows by about 80 MB and stays there. On the sixth redeploy the whole server stops with `OutOfMemoryError: Metaspace`. Somebody raises `-Xmx`, and the server stops with the same error the next time.

`-Xmx` only sizes the heap, and the area that filled up is metaspace. To know what to fix, you first need to know what each memory area holds.

## What the stack, heap and metaspace hold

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

Metaspace holds class descriptions: which methods and fields a class has, and its bytecode. The number of classes in an ordinary app barely changes after startup, so metaspace stays level too. If it keeps rising, classes are being loaded and never cleaned up. Repeated redeploys can cause this.

## When classes are initialised, and NoClassDefFoundError

The JVM doesn't load every class at startup. A class is initialised only when code uses it for the first time, with `new` or a call to a `static` method. That is when the `static` assignments and the `static { }` block run, exactly once. If two threads use the class at that moment, the JVM lets one initialise it and makes the other wait.

Don't put anything likely to fail in there, such as reading a file or opening a connection. If initialisation throws, the class is marked as broken for good and the JVM won't try again. The first call shows an `ExceptionInInitializerError` with its cause. From the second call on, all you get is `NoClassDefFoundError: Could not initialize class`, which reads like a missing jar, so many people waste time looking for one. Find the first failure in the log.

When the class really is missing, there are two errors with similar names. `ClassNotFoundException` means the code went looking for a class by name and didn't find it. `NoClassDefFoundError` without the word "initialize" means the class was there at compile time and isn't there at runtime, often because of a jar with `provided` scope.

## ClassCastException when two ClassLoaders load the same class

The same week, a plugin reports `class com.shop.Order cannot be cast to class com.shop.Order`. The two class names in the message are identical.

The component that loads classes is called a ClassLoader. A JVM has several, arranged in a tree. When a class is needed, a loader asks its parent first and only searches for itself if the parent has nothing. That is why there is one `java.lang.String` in the whole JVM and your app can't replace it. Tomcat and plugin systems add a separate loader per app so that two apps can use different versions of a library, and this loader looks inside the app first.

To the JVM, a class's identity is its name together with the loader that loaded it. If the same `Order.class` sits both in the app and in the server's shared folder, it can be loaded twice and become two different types that can't be cast to each other. Run with `-Xlog:class+load` to see which jar each class came from, then remove one of the copies.

## ClassLoader leaks when redeploying on Tomcat

Back to Tomcat. Redeploying means dropping the old loader and creating a new one. The old loader and all of its classes are cleaned up only when nothing points to any class or object inside. One leftover reference is enough to keep everything, as in this example:

```java
static final ThreadLocal<PriceFormatter> FMT = ThreadLocal.withInitial(PriceFormatter::new);   // an app class
// Tomcat's threads survive redeploys -> hold PriceFormatter -> hold the old loader -> metaspace never shrinks
// Fix: FMT.remove() in each request's finally
```

`PriceFormatter` is just one small object. But every object knows its class, the class knows its loader, and the loader holds every class in the app. So none of the 80 MB is cleaned up.

To find the reference that holds the old loader, run `jcmd <pid> VM.classloader_stats` after a few redeploys. If several webapp loaders exist at once, the app has a ClassLoader leak. Then take a heap dump, open it in Eclipse MAT, pick an old loader and look at Path to GC Roots. Besides `ThreadLocal`, the usual finds are threads the app started and never stopped, and JDBC drivers still registered in `DriverManager`.

Given the choice, I drop this style of redeploy altogether and start a new container each time. When the old process stops, the operating system takes back all of its memory.

The post on [garbage collectors](https://steelreed.com/en/posts/garbage-collector-g1-zgc-va-oom/) says more about GC roots and reading heap dumps.

## Exercises

### Exercise 1: Find the cause of a NoClassDefFoundError

Production log, first call to `PricingRules`: `ExceptionInInitializerError`, caused by `NumberFormatException: For input string: ""`. Every later call: `NoClassDefFoundError: Could not initialize class PricingRules`. An AI reads the later line and suggests adding the missing jar to the classpath. What do you answer, and where is the fix?

::::deep[Solution to Exercise 1]
No jar is missing. The class is there, but its initialisation once threw, so the JVM won't let anyone use it. The very first line shows what broke, something like `static final int MAX = Integer.parseInt(System.getenv("PRICING_MAX"))` with an empty environment variable.

Fill in the variable, restart, and it works. To hear about it sooner next time, move the value into `@ConfigurationProperties` with `@Validated`: if it is missing, the app refuses to start and says so clearly, before the first customer finds out.
::::

### Exercise 2: Find the thread holding an old ClassLoader

`VM.classloader_stats` shows 6 `ParallelWebappClassLoader`s. In the heap dump, an old loader is held by `Thread "pool-3-thread-1"` through a `ThreadLocal`. What does the thread's name tell you, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
`pool-3-thread-1` is the default name you get from `Executors.new...`, while Tomcat's own threads are called `http-nio-...`. So the app created an executor and didn't shut it down when it was undeployed. The thread lives on, holds an object from the old app, and drags the loader along.

In the first 15 minutes, restart Tomcat completely to get the metaspace back.

The real fix is to shut the executor down in `@PreDestroy`, or declare it as a bean so that Spring does it. Add `ThreadLocal.remove()` in a `finally`. And give the pool a name, so the next dump tells you at once which part of the app created the thread.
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
