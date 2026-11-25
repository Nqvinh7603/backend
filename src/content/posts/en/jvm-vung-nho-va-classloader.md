---
title: "Inside the JVM: runtime memory areas, class loading and ClassLoaders"
description: "Where a running Java program lives in memory: heap, stack, metaspace, PC register, code cache; how classes are loaded, linked and initialized; the ClassLoader tree, parent delegation, why the same class name can be two different types, and ClassLoader leaks."
date: 2026-11-19
area: java-core
level: senior
kind: concept
series: backend-advanced
tags: [jvm, classloader, metaspace, bytecode, class-loading]
---

Senior Java interviews almost always ask "how does the JVM divide memory" and "how do ClassLoaders work". This post answers both with experiments on JDK 21, enough to know where `StackOverflowError`, `Metaspace` and `ClassCastException: Cannot cast X to X` come from. GC and the kinds of `OutOfMemoryError` are in [the next post](/en/posts/garbage-collector-g1-zgc-va-oom).

:::summary
- Per thread: PC register, JVM stack, native stack. Shared: heap, metaspace, code cache.
- Objects and arrays on the heap; locals in frames; `static` fields in the heap `Class` object (since JDK 8).
- A class goes through loading, linking (verify, prepare, resolve), initialization (`<clinit>`) on first real use.
- Three loaders (bootstrap, platform, application), parent first; a class is **name + the loader that defined it**.
- Trap #1: a static map, ThreadLocal or never-stopped thread holds a child loader's class; metaspace grows every redeploy.

**Picture it:** the JVM is a workshop: metaspace is the blueprint cabinet, the heap the warehouse, each thread a worker with a bench (stack) and a note of the current step (PC). Two people filing the same blueprint in two cabinets make two different products.
:::

**At a glance:**

```mermaid
flowchart LR
  SRC[".java"] -->|javac| CLS[".class bytecode"]
  CLS --> CL["ClassLoader: load, link, init"]
  CL --> META["Metaspace: class metadata"]
  CL --> MIRROR["Class object on heap: static fields"]
  META --> EXE["Execution engine"]
  EXE --> INT["Interpreter"]
  EXE --> JIT["JIT C1/C2 → code cache"]
  EXE --> T["Per thread: PC + stack frames"]
  T --> HEAP["Heap: objects, arrays"]
  HEAP --> GC["GC frees unreachable objects"]
```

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

## 1. Runtime memory areas

**Key idea:** three areas per thread, two shared; HotSpot implements the method area as metaspace and adds a code cache.

| Area | Per thread or shared | Holds | Error when full |
| --- | --- | --- | --- |
| PC register | per thread | offset of the bytecode being executed (undefined in native methods) | none |
| JVM stack | per thread | frames: locals, operand stack, return address | `StackOverflowError` |
| Native method stack | per thread | frames of C/C++ code (JNI) | `StackOverflowError` |
| Heap | shared | all objects, arrays, `Class` objects, string pool | `OutOfMemoryError: Java heap space` |
| Metaspace | shared | class metadata: methods, fields, bytecode, runtime constant pool | `OutOfMemoryError: Metaspace` |
| Code cache | shared | machine code produced by the JIT | JIT stops, app slows sharply (`CodeCache is full` warning) |

Real RSS also includes OS thread stacks, direct buffers and GC structures: see [the JVM in containers](/en/posts/bo-nho-ao-page-cache-va-jvm).

```java
public class Booking {
    static int created = 0;                 // static field: inside the Booking.class object (heap)
    private final String code;              // instance field: inside the Booking object (heap)

    Booking(String code) { this.code = code; created++; }

    static Booking open(String code) {
        int len = code.length();            // local: in open()'s frame on the stack
        Booking b = new Booking(code);      // b (the reference) in the frame, the object on the heap
        return b;
    }
}
```

:::pitfall["Statics live in the method area" is outdated]{level=senior}
JDK 8 removed PermGen: class metadata moved to metaspace (native), and the **values** of `static` fields live in the `java.lang.Class` object (the class mirror) on the heap. So a growing `static Map` fills the **heap** (`Java heap space`); metaspace only fills with too many classes (generated proxies, leaked loaders on redeploy).
:::

### Stack frames and the PC register

Each method call pushes a frame onto the thread's stack; the PC register points at the next bytecode instruction so the thread resumes at the right place after the OS switches it out. Look at the bytecode with `javap -c -p Room`:

```java
int total(int pricePerNight) {
    int sum = nights * pricePerNight;
    if (sum > 1000) sum -= 50;
    return sum;
}
```

```text
 0: aload_0                // slot 0 is this
 1: getfield  #7           // Field nights:I
 4: iload_1                // slot 1 is pricePerNight
 5: imul
 6: istore_2               // slot 2 is sum
 7: iload_2
 8: sipush    1000
11: if_icmple 17           // sum <= 1000: PC jumps to 17
14: iinc      2, -50
17: iload_2
18: ireturn
```

- The numbers on the left are offsets, exactly what the PC holds; jumps (`if_icmple`, `goto`) just assign the PC.
- `StackOverflowError`: recursion too deep; size set with `-Xss` (1 MB by default on Linux x64).

::::deep[Bytecode, stacks and escape analysis]
- `this` is local slot 0 of an instance method; `static` methods have no such slot, hence no `this`.
- The JVM is a stack machine: arithmetic pushes operands onto the operand stack and pops them (`iload`, `imul`, `istore`).
- With the default stack, the small recursive method in the experiment went tens of thousands of levels deep, depending on frame size and whether it had been JIT-compiled.
- Up to JDK 7, `static` fields lived in PermGen (a fixed area that was part of the heap). The string pool moved to the heap in JDK 7.
- The C2 JIT's **escape analysis** (does the object escape the method?): a non-escaping object may be split into locals (scalar replacement) and never allocated on the heap. That's why a loop doing `new byte[64]` a million times sometimes triggers no GC at all. "Objects always live on the heap" is true semantically, not in the implementation; don't design around it, but remember it when reading benchmarks.

| Instruction | Used for | When the target is chosen |
| --- | --- | --- |
| `invokestatic` | `static` methods | at link time, no polymorphism |
| `invokespecial` | constructors `<init>`, `private` methods (before JDK 11), `super.method()` | fixed to the class named in the instruction, not the runtime type |
| `invokevirtual` | class instance methods | at run time, by the object's actual type (vtable) |
| `invokeinterface` | calls through an interface type | at run time, via the itable |
| `invokedynamic` | lambdas, string concatenation (JDK 9+), pattern `switch` | the first call runs a bootstrap method, then the call site is fixed |

Since JDK 11 (nestmates), calls to `private` methods inside the same class usually compile to `invokevirtual`, but they still can't be overridden because `private` methods aren't in the vtable. Dynamic dispatch and its cost are in [inheritance and polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh).
::::

## 2. A class's life: loading, linking, initialization

**Key idea:** the JVM loads classes lazily, in three steps; the step that runs your code (`<clinit>`) runs only once.

```mermaid
flowchart LR
  L["Loading: read bytes, create Class"] --> V["Verify: bytecode is valid"]
  V --> P["Prepare: statics = 0/null"]
  P --> R["Resolve: names → addresses (may be lazy)"]
  R --> I["Initialize: run clinit once"]
```

| Triggers initialization | Does not |
| --- | --- |
| `new`, calling a `static` method, reading/writing a non-constant `static` field | Reading a compile-time constant (`static final int X = 42`) |
| `Class.forName(name)` (initializes by default), invoking a method via reflection | `ClassLoader.loadClass`, `Class.forName(name, false, loader)` |
| Initializing a subclass (superclass first); the class holding `main` | Declaring an array `Config[]` |

```text
1. read Config.CONST = 42          ← constant: no initialization
2. loadClass done: Config          ← loading only
3. forName(init=false) done
  Config <clinit> runs             ← first read of a non-constant field
4. read Config.value = 7
5. forName again: nothing printed  ← <clinit> runs only once
```

The JVM holds a lock while running `<clinit>`, so class initialization is thread-safe for free: the basis of the holder idiom for lazy singletons ([creating objects properly](/en/posts/tao-object-static-factory-builder-singleton)). If `<clinit>` throws, the class is broken forever in that loader.

:::pitfall[`ClassNotFoundException` and `NoClassDefFoundError` are not the same]{level=mid}
| | `ClassNotFoundException` (checked) | `NoClassDefFoundError` (Error) |
| --- | --- | --- |
| When | Loading by name (`Class.forName`, `loadClass`) finds nothing | Compiled against the class, can't load it at run time |
| Usual cause | Missing jar, wrong name, wrong loader | Jar missing at run time (`provided` scope), or the class's `<clinit>` threw earlier |

Investigate: the first `Caused by`, `mvn dependency:tree`, run with `-verbose:class` (or `-Xlog:class+load`).
:::

::::deep[Class loading steps in detail]
- Loading: read bytecode, create metadata and the `Class` object.
- Linking: verify the bytecode is safe, prepare default values for `static` fields, resolve symbolic references into real ones.
- Initialization: run `<clinit>` (the `static` assignments and `static {}` blocks in source order).
- A compile-time constant is copied into the using class, so reading it never touches the original class.
- A class broken by `<clinit>`: the first time you see `ExceptionInInitializerError`, afterwards `NoClassDefFoundError: Could not initialize class`.
- `-verbose:class` shows which jar each class was loaded from; `mvn dependency:tree` shows which jar provides it.
::::

## 3. The ClassLoader tree and parent delegation

**Key idea:** three built-in loaders since JDK 9, each asking its parent before searching itself, so `java.lang.String` is always the JDK's single copy.

```mermaid
flowchart BT
  APP["Application: classpath, -cp"] --> PLAT["Platform: java.sql, java.xml..."]
  PLAT --> BOOT["Bootstrap: java.base (null in Java)"]
  CUSTOM["Your loader / Tomcat's / Spring Boot's"] --> APP
```

Real output on JDK 21:

```text
String      -> null          // the bootstrap loader shows up as null
java.sql    -> platform
Main        -> app
app parent  -> platform
```

The logic in `ClassLoader.loadClass` (simplified):

```java
protected Class<?> loadClass(String name, boolean resolve) throws ClassNotFoundException {
    synchronized (getClassLoadingLock(name)) {
        Class<?> c = findLoadedClass(name);              // 1. already loaded: return it
        if (c == null) {
            try {
                c = (parent != null) ? parent.loadClass(name, false)
                                     : findBootstrapClassOrNull(name);   // 2. ask the parent
            } catch (ClassNotFoundException ignored) { }
            if (c == null) c = findClass(name);          // 3. parent failed: search yourself
        }
        return c;
    }
}
```

To write your own loader, **override `findClass`** (read bytes from anywhere, then call `defineClass`), not `loadClass`, so delegation stays intact.

| Why delegation | Example |
| --- | --- |
| Safety | An app can't replace `java.lang.String` or `System`; defining a class in `java.*` throws `SecurityException: Prohibited package name: java.lang` |
| One copy | Every loader sees the same `Object` and `String`, so objects passed around keep the same type |

:::pitfall[Same name, same bytecode, different loader: different type]{level=senior}
The JVM identifies a class by the pair **(fully qualified name, defining loader)**. Two loaders each loading `Greeter.class` from the same directory:

```text
same name   -> true
same class  -> false
a.hello     -> hello #1
a.hello     -> hello #2
b.hello     -> hello #1        // separate static field: two different "singletons"
isInstance  -> false
cast        -> Cannot cast Greeter to Greeter
```

`ClassCastException: X cannot be cast to X` or `LinkageError: loader constraint violation` means one class was loaded twice. Common with Spring Boot DevTools, plugins loading their own jars, app servers with duplicate jars.
:::

Not every loader asks its parent first: Tomcat gives each web app a **child-first** loader (search `WEB-INF/lib` first) so two apps can use two library versions; a Spring Boot fat jar uses `LaunchedClassLoader` to read the jars in `BOOT-INF/lib`.

::::deep[ClassLoader leaks: why metaspace grows on every redeploy]
A class is only unloaded when its loader is unreachable, and a loader stays reachable as long as **any** class, object or `Class` it loaded is still referenced. A single path from a GC root to one object of the old app keeps every class of the old app in metaspace.

The usual paths when redeploying on an app server or reloading plugins:

- A thread the app started and never stopped (scheduler, thread pool): threads are GC roots, and their `contextClassLoader` points at the old loader.
- A `ThreadLocal` on a server thread holding an app object (the thread outlives many deploys).
- Registrations in something owned by a parent loader: a JDBC driver in `DriverManager`, a listener in a shared library, `Runtime.addShutdownHook`.
- A `static` cache in a shared library holding app objects.

Symptom: after a few redeploys, `OutOfMemoryError: Metaspace`. Check with `jcmd <pid> VM.classloader_stats` (loaders and classes per loader) or a heap dump: find many instances of the app's loader (for example `ParallelWebappClassLoader`) and look at the "path to GC roots". For services in containers each deploy is a new JVM, so this is rarer; it comes back with code that generates classes without bound (proxies, script engines, Groovy).

Also: the bootstrap loader is written in C++ and loads `java.base`; platform loads modules such as `java.sql`; application loads the classpath. DevTools' restart loader holds your code while libraries live in another loader. Tomcat's child-first loader still leaves JDK and Servlet API classes to the parent. A custom loader can read bytes from a file, jar, network or encrypted source.
::::

## 4. The execution engine: interpreter, JIT and code cache

**Key idea:** bytecode is interpreted first; hot methods are JIT-compiled to machine code kept in the code cache.

| Point | Detail |
| --- | --- |
| Tiered compilation | C1 compiles fast with light optimization; very hot methods are recompiled by C2 from collected profiles |
| Deoptimize | A broken assumption (a new type shows up) drops back to the interpreter, then recompiles |
| Warm-up | A fresh service is slower; benchmarks use JMH ([Java basics](/en/posts/java-co-ban)) |
| Code cache full | The JIT stops, the app slows sharply with no exception; raise `-XX:ReservedCodeCacheSize` |

:::tradeoff[Why Java goes through bytecode instead of compiling straight to machine code]{level=mid}
| | Bytecode + JIT | GraalVM native image (AOT) |
| --- | --- | --- |
| Gain | One `.class` runs on every OS/CPU, verified before running, many languages (Kotlin, Scala, Groovy), optimizes for real behaviour | Starts in tens of milliseconds |
| Cost | Slower startup, more memory during warm-up | Every reflective access declared up front, no profile-based optimization |
| Fits | Long-running services | CLIs, serverless |
:::

::::deep[What the JIT can optimize]
- C2 uses collected profiles: actual types seen, branches taken.
- Thanks to run-time profiles, the JIT does what a static compiler can't risk: inline a virtual call when only one actual type has been seen, drop redundant checks.
- The code cache fills up with huge apps and lots of generated code. The effect of warm-up on deploys and autoscaling is covered in the JIT question in [Java basics](/en/posts/java-co-ban).
- Bytecode verification is the JVM's first line of defence.
::::

## Exercises

### Exercise 1: two loaders, two types

**Task:** write `DirLoader extends ClassLoader` that reads `.class` files from a directory. Use two instances to load the same `Greeter` (with a `static int counter` and a `hello()` method that increments it). Then show: the two `Class` objects differ, the `static` fields are separate, and an object from one loader can't be cast to the other loader's type.

::::deep[Solution to Exercise 1]
The loader's parent is the platform loader, not the app loader; otherwise the app loader (which sees the same directory through the classpath) would load `Greeter` first and both loaders would share one class.

```java
// plugin/Greeter.java (compiled separately: javac -d plugin plugin/Greeter.java)
public class Greeter {
    public static int counter = 0;
    public String hello() { counter++; return "hello #" + counter; }
}
```

```java
import java.nio.file.*;

public class Main {
    static class DirLoader extends ClassLoader {
        private final Path dir;
        DirLoader(Path dir, ClassLoader parent) { super(parent); this.dir = dir; }

        @Override
        protected Class<?> findClass(String name) throws ClassNotFoundException {
            try {
                byte[] b = Files.readAllBytes(dir.resolve(name.replace('.', '/') + ".class"));
                return defineClass(name, b, 0, b.length);
            } catch (java.io.IOException e) {
                throw new ClassNotFoundException(name, e);
            }
        }
    }

    public static void main(String[] args) throws Exception {
        Path dir = Path.of(args[0]);
        ClassLoader a = new DirLoader(dir, ClassLoader.getPlatformClassLoader());
        ClassLoader b = new DirLoader(dir, ClassLoader.getPlatformClassLoader());
        Class<?> ga = a.loadClass("Greeter");
        Class<?> gb = b.loadClass("Greeter");
        System.out.println("same class  -> " + (ga == gb));
        Object oa = ga.getDeclaredConstructor().newInstance();
        Object ob = gb.getDeclaredConstructor().newInstance();
        System.out.println("a.hello     -> " + ga.getMethod("hello").invoke(oa));
        System.out.println("a.hello     -> " + ga.getMethod("hello").invoke(oa));
        System.out.println("b.hello     -> " + gb.getMethod("hello").invoke(ob));
        System.out.println("isInstance  -> " + ga.isInstance(ob));
        try {
            ga.cast(ob);
        } catch (ClassCastException e) {
            System.out.println("cast        -> " + e.getMessage());
        }
    }
}
```

Run `javac -d app Main.java && java -cp app Main plugin` (JDK 21):

```text
same class  -> false
a.hello     -> hello #1
a.hello     -> hello #2
b.hello     -> hello #1
isInstance  -> false
cast        -> Cannot cast Greeter to Greeter
```

This is how plugin systems and app servers isolate library versions, and also why a "singleton" can exist twice in one JVM.
::::

### Exercise 2: predict the initialization order

**Task:** a nested class `Config` has a `static { println("Config <clinit> runs") }` block, a constant `static final int CONST = 42` and `static int value = 7`. Predict which lines print before "Config <clinit> runs": reading `Config.CONST`, `loader.loadClass("Init$Config")`, `Class.forName("Init$Config", false, loader)`, reading `Config.value`, a second `Class.forName("Init$Config")`.

::::deep[Solution to Exercise 2]
The first three don't initialize: the compile-time constant is copied into `Init`, and `loadClass` and `forName(..., false, ...)` only load. Reading `Config.value` (a non-constant field) triggers `<clinit>`. The later `forName` sees the class is already initialized and doesn't run it again.

```java
public class Init {
    static class Config {
        static { System.out.println("  Config <clinit> runs"); }
        static final int CONST = 42;
        static int value = 7;
    }

    public static void main(String[] args) throws Exception {
        System.out.println("1. read Config.CONST = " + Config.CONST);
        ClassLoader cl = Init.class.getClassLoader();
        Class<?> c = cl.loadClass("Init$Config");
        System.out.println("2. loadClass done: " + c.getSimpleName());
        Class.forName("Init$Config", false, cl);
        System.out.println("3. forName(init=false) done");
        System.out.println("4. read Config.value = " + Config.value);
        Class.forName("Init$Config");
        System.out.println("5. forName again: nothing printed");
    }
}
```

The output matches the listing in section 2. Lesson for library authors: keep `<clinit>` free of heavy or failure-prone work (reading files, opening connections); a failure there turns into a confusing `NoClassDefFoundError` on every later use.
::::

## Remember

- [ ] Name which areas are per thread and which shared, and the error when each fills up.
- [ ] Explain why `static` fields and the string pool live on the heap since JDK 7/8.
- [ ] Know which actions trigger class initialization and why it's thread-safe.
- [ ] Draw the ClassLoader tree and say why parent delegation exists.
- [ ] Diagnose `X cannot be cast to X`.
- [ ] Find why metaspace grows after redeploys.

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
