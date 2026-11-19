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

Senior Java interviews almost always ask "how does the JVM divide memory" and "how do ClassLoaders work". This post answers both with experiments on JDK 21, enough for you to read `StackOverflowError`, `Metaspace` and `ClassCastException: Cannot cast X to X` and know which area each comes from. GC and the kinds of `OutOfMemoryError` are in [the next post](/en/posts/garbage-collector-g1-zgc-va-oom).

:::summary
- Per thread: PC register, JVM stack (frames), native stack. Shared: heap, metaspace, code cache.
- Objects and arrays live on the heap; locals and references live in frames. `static` fields live in the `Class` object on the heap (since JDK 8), not in metaspace.
- A class goes through loading, linking (verify, prepare, resolve) and initialization (`<clinit>`). Initialization only happens on the first real use.
- Three built-in loaders: bootstrap, platform, application. Parent delegation: ask the parent first, load yourself only if it can't.
- A class is identified by **name + the loader that defined it**. Two loaders loading the same `.class` file produce two different types.
- Trap #1: holding one reference to a class loaded by a child loader (static map, ThreadLocal, a thread that never stops) keeps the loader and all its classes alive, so metaspace grows with every redeploy.

**Picture it:** the JVM is a workshop. Metaspace is the cabinet of blueprints, the heap is the warehouse of finished goods, and each thread is a worker with a bench (stack) and a note saying "I'm at step N" (PC register). ClassLoaders fetch blueprints, and if two of them file the same blueprint in two cabinets, the workshop treats them as two different products.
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

**Key idea:** the JVM spec defines five areas: three per thread (PC register, JVM stack, native method stack) and two shared (heap, method area). HotSpot implements the method area as metaspace (native memory outside the heap) and adds a code cache for JIT-compiled code.

| Area | Per thread or shared | Holds | Error when full |
| --- | --- | --- | --- |
| PC register | per thread | offset of the bytecode being executed (undefined in native methods) | none |
| JVM stack | per thread | frames: locals, operand stack, return address | `StackOverflowError` |
| Native method stack | per thread | frames of C/C++ code (JNI) | `StackOverflowError` |
| Heap | shared | all objects, arrays, `Class` objects, string pool | `OutOfMemoryError: Java heap space` |
| Metaspace | shared | class metadata: methods, fields, bytecode, runtime constant pool | `OutOfMemoryError: Metaspace` |
| Code cache | shared | machine code produced by the JIT | JIT stops, app slows sharply (`CodeCache is full` warning) |

There is also other native memory: OS thread stacks, direct buffers, GC data structures. All of it together is the RSS (memory the process really uses), covered in [the JVM in containers](/en/posts/bo-nho-ao-page-cache-va-jvm).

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
Up to JDK 7, `static` fields lived in PermGen (a fixed area that was part of the heap). JDK 8 removed PermGen: class metadata moved to metaspace (native), and the **values** of `static` fields live in the `java.lang.Class` object (the class mirror) on the heap. The string pool moved to the heap in JDK 7.

Practical consequence: a growing `static Map` fills the **heap** (`Java heap space`), not metaspace. Metaspace only fills up when there are too many classes (dynamically generated proxies, leaked loaders on redeploy).
:::

### Stack frames and the PC register

**Key idea:** each method call pushes a frame onto the thread's stack; returning pops it. The thread's PC register points at the next bytecode instruction in the current method; that's how a thread resumes at the right place after the OS switches it out.

Look at the bytecode with `javap -c -p Room`:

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

- The numbers on the left are offsets; the PC register holds exactly this number. Jumps (`if_icmple`, `goto`) just assign the PC.
- `this` is nothing special in bytecode: it's local slot 0 of an instance method. `static` methods have no such slot, hence no `this`.
- The JVM is a stack machine: arithmetic pushes operands onto the operand stack and pops them (`iload`, `imul`, `istore`).

`StackOverflowError` happens when recursion is so deep that the thread's stack runs out. The size is set with `-Xss` (1 MB by default on Linux x64); with the default stack, the small recursive method in the experiment went tens of thousands of levels deep, depending on frame size and whether the method had been JIT-compiled.

::::deep[The five method-call instructions in bytecode]
| Instruction | Used for | When the target is chosen |
| --- | --- | --- |
| `invokestatic` | `static` methods | at link time, no polymorphism |
| `invokespecial` | constructors `<init>`, `private` methods (before JDK 11), `super.method()` | fixed to the class named in the instruction, not the runtime type |
| `invokevirtual` | class instance methods | at run time, by the object's actual type (vtable) |
| `invokeinterface` | calls through an interface type | at run time, via the itable |
| `invokedynamic` | lambdas, string concatenation (JDK 9+), pattern `switch` | the first call runs a bootstrap method, then the call site is fixed |

Since JDK 11 (nestmates), calls to `private` methods inside the same class usually compile to `invokevirtual`, but they still can't be overridden because `private` methods aren't in the vtable. Dynamic dispatch and its cost are in [inheritance and polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh).
::::

:::til["Objects always live on the heap" is true semantically, not in the implementation]{level=senior}
In Java semantics every object is on the heap. But the C2 JIT does **escape analysis** (does the object escape the method?): an object that doesn't escape may be split into a few locals (scalar replacement) and never allocated on the heap. That's why a loop doing `new byte[64]` a million times sometimes triggers no GC at all. Don't design around it, but remember it when reading benchmarks.
:::

## 2. A class's life: loading, linking, initialization

**Key idea:** the JVM loads classes lazily, only when needed. Each class goes through loading (read bytecode, create metadata and the `Class` object), linking (verify the bytecode is safe, prepare default values for `static` fields, resolve symbolic references into real ones), then initialization (run `<clinit>`: the `static` assignments and `static {}` blocks in source order).

```mermaid
flowchart LR
  L["Loading: read bytes, create Class"] --> V["Verify: bytecode is valid"]
  V --> P["Prepare: statics = 0/null"]
  P --> R["Resolve: names → addresses (may be lazy)"]
  R --> I["Initialize: run clinit once"]
```

**Initialization** (the step that runs your code) only happens on the first active use:

- `new`, calling a `static` method, reading or writing a non-constant `static` field.
- `Class.forName(name)` (initializes by default), invoking a method via reflection.
- Initializing a subclass initializes the superclass first. The class holding `main` is initialized at startup.

These do not initialize: reading a compile-time constant (`static final int X = 42`, copied into the using class), `ClassLoader.loadClass`, `Class.forName(name, false, loader)`, declaring an array `Config[]`. A run:

```text
1. read Config.CONST = 42          ← constant: no initialization
2. loadClass done: Config          ← loading only
3. forName(init=false) done
  Config <clinit> runs             ← first read of a non-constant field
4. read Config.value = 7
5. forName again: nothing printed  ← <clinit> runs only once
```

The JVM holds a lock while running `<clinit>`, so class initialization is thread-safe for free. That's the basis of the holder idiom for lazy singletons (see [creating objects properly](/en/posts/tao-object-static-factory-builder-singleton)). The flip side: if `<clinit>` throws, the class is broken forever in that loader; the first time you see `ExceptionInInitializerError`, afterwards `NoClassDefFoundError: Could not initialize class`.

:::pitfall[`ClassNotFoundException` and `NoClassDefFoundError` are not the same]{level=mid}
- **`ClassNotFoundException`** (checked): you actively loaded by name (`Class.forName`, `loadClass`) and it wasn't found. Usually a missing jar, wrong name, or wrong loader.
- **`NoClassDefFoundError`** (Error): the code was compiled against the class, but at run time the JVM can't load it. Two common causes: the jar was there at build time but not at run time (`provided` scope, see [Maven](/en/posts/maven-va-cau-truc-du-an-spring-boot)), or the class's `<clinit>` threw earlier.

How to investigate: read the first `Caused by`, run `mvn dependency:tree` to see which jar provides the class, and run with `-verbose:class` (or `-Xlog:class+load`) to see where each class was loaded from.
:::

## 3. The ClassLoader tree and parent delegation

**Key idea:** since JDK 9 there are three built-in loaders: bootstrap (written in C++, loads `java.base`), platform (modules such as `java.sql`), application (your classpath). Before searching itself, each loader asks its parent; that's why `java.lang.String` is always the JDK's and exists only once.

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

To write your own loader, **override `findClass`**, not `loadClass`, so delegation stays intact: read the bytes from anywhere (file, jar, network, encrypted) and call `defineClass`.

Why delegation exists:

- **Safety**: an app can't replace `java.lang.String` or `System` with its own. Try defining a class in a `java.*` package from an ordinary loader and the JVM throws `SecurityException: Prohibited package name: java.lang`.
- **One copy**: every loader sees the same `Object` and `String`, so objects passed between parts of the app still have the same type.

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

`ClassCastException: X cannot be cast to X` or `LinkageError: loader constraint violation` means one class was loaded twice by two loaders. Common with Spring Boot DevTools (the restart loader holds your code, libraries live in another loader), plugins loading their own jars, or app servers with the same jar in both the server and the app directory.
:::

Not every loader asks its parent first. Tomcat gives each web app a **child-first** loader (search `WEB-INF/lib` first, except JDK and Servlet API classes) so two apps can use two versions of a library. A Spring Boot fat jar uses `LaunchedClassLoader` to read the jars nested in `BOOT-INF/lib` (see [Maven and fat jars](/en/posts/maven-va-cau-truc-du-an-spring-boot)).

::::deep[ClassLoader leaks: why metaspace grows on every redeploy]
A class is only unloaded when its loader is unreachable, and a loader stays reachable as long as **any** class, object or `Class` it loaded is still referenced. A single path from a GC root to one object of the old app keeps every class of the old app in metaspace.

The usual paths when redeploying on an app server or reloading plugins:

- A thread the app started and never stopped (scheduler, thread pool): threads are GC roots, and their `contextClassLoader` points at the old loader.
- A `ThreadLocal` on a server thread holding an app object (the thread outlives many deploys).
- Registrations in something owned by a parent loader: a JDBC driver in `DriverManager`, a listener in a shared library, `Runtime.addShutdownHook`.
- A `static` cache in a shared library holding app objects.

Symptom: after a few redeploys, `OutOfMemoryError: Metaspace`. Check with `jcmd <pid> VM.classloader_stats` (loaders and classes per loader) or a heap dump: find many instances of the app's loader (for example `ParallelWebappClassLoader`) and look at the "path to GC roots". For services in containers each deploy is a new JVM, so this is rarer; it comes back with code that generates classes without bound (proxies, script engines, Groovy).
::::

## 4. The execution engine: interpreter, JIT and code cache

**Key idea:** bytecode is interpreted first; methods called often are compiled by the JIT into machine code stored in the code cache. HotSpot uses tiered compilation: C1 compiles fast with light optimization; very hot methods are recompiled by C2 with aggressive optimization based on collected profiles (actual types seen, branches taken).

- Thanks to run-time profiles, the JIT does what a static compiler can't risk: inline a virtual call when only one actual type has been seen, drop redundant checks. If an assumption breaks (a new type shows up), the JVM **deoptimizes** back to the interpreter and recompiles.
- Operational consequence: a freshly started service is slower than a warmed-up one; benchmarks need warm-up (use JMH). The effect on deploys and autoscaling is covered in the JIT question in [Java basics](/en/posts/java-co-ban).
- If the code cache fills up (huge apps, lots of generated code), the JIT stops compiling and the app slows down sharply without any exception; raise it with `-XX:ReservedCodeCacheSize`.

:::tradeoff[Why Java goes through bytecode instead of compiling straight to machine code]{level=mid}
- **Gain**: one `.class` file runs on every OS and CPU with a JVM; the JVM can verify bytecode before running it (the first line of defence); many languages (Kotlin, Scala, Groovy) share the JVM; the JIT optimizes for real behaviour.
- **Cost**: slower startup and more memory during warm-up than a precompiled binary.
- **Alternative**: GraalVM native image compiles ahead of time (AOT) to a binary that starts in tens of milliseconds, but every reflective access must be declared up front and profile-based optimization is lost. Good for CLIs and serverless; long-running services usually stay on the JIT.
:::

## Exercises

### Exercise 1: two loaders, two types

**Task:** write `DirLoader extends ClassLoader` that reads `.class` files from a directory. Use two instances to load the same `Greeter` (with a `static int counter` and a `hello()` method that increments it), then show: the two `Class` objects differ, the `static` fields are separate, and an object from one loader can't be cast to the other loader's type.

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

- Name which areas are per thread and which are shared, and what error each one throws when full.
- Explain why `static` fields and the string pool are on the heap since JDK 7/8, while metaspace only holds metadata.
- Know which operations trigger class initialization and why class initialization is thread-safe.
- Draw the ClassLoader tree, describe parent delegation and why it exists.
- Diagnose `X cannot be cast to X` and metaspace growth after redeploys.

## Interview questions

:::interview[What memory areas does the JVM have?]{level=mid}
**Three per thread (PC register, JVM stack, native stack) and two shared (the heap, and the method area that HotSpot implements as metaspace); HotSpot adds a code cache for JIT-compiled code.**

- Heap: objects, arrays, `Class` objects (holding `static` fields), the string pool. Managed by GC. Full: `Java heap space`.
- Metaspace: class metadata, method bytecode, runtime constant pool; native memory. Full: `OutOfMemoryError: Metaspace`.
- Stack: one frame per method call (locals, operand stack). Full: `StackOverflowError`.
- PC register: the offset of the bytecode the thread is executing.

Typical follow-up: all of this adds up to much more than `-Xmx`, so sizing a container limit from the heap alone is wrong.
:::

:::interview[Where do `static` variables live in memory?]{level=senior}
**Since JDK 8, the values of `static` fields live in the class's `java.lang.Class` object, on the heap; metaspace only holds the metadata describing the fields.**

Before JDK 8 they were in PermGen. Consequence: a growing `static` collection causes `Java heap space` and stays reachable as long as the class is loaded (the class mirror is reachable through its loader). Material saying "statics live in the method area" describes the pre-JDK 8 model.
:::

:::interview[Where does the PC register get the next instruction from? Why does every thread need its own?]{level=mid}
**Method bytecode lives in metaspace; the thread's PC register only holds the offset of the current instruction in the current method and is updated after each instruction or on a jump.**

Bytecode is shared by all threads and never changes, while "how far along am I" differs per thread. Many threads run the same method at different offsets, and after a context switch each thread must resume at its own offset. In a native method the PC is undefined because the JVM doesn't manage that code.
:::

:::interview[Describe how a class is loaded. When does a static block run?]{level=mid}
**Loading (read bytecode, create metadata and the `Class` object), linking (verify, prepare, resolve), initialization (run `<clinit>`); the static block runs in the last step, on the first active use.**

Active use: `new`, calling a `static` method, reading/writing a non-constant `static` field, `Class.forName(name)`, initializing a subclass. Not active: reading a compile-time constant, `loadClass`, declaring an array. `<clinit>` runs exactly once under a JVM lock; if it throws, later uses get `NoClassDefFoundError: Could not initialize class`.
:::

:::interview[What is the parent delegation model and why does Java need it?]{level=mid}
**Each ClassLoader asks its parent before loading a class itself; only if the parent can't find it does it call its own `findClass`.**

The chain since JDK 9 is application → platform → bootstrap. Benefits: core classes like `String` are always the JDK's and exist once (safety and type consistency), and classes aren't loaded twice. Custom loaders should override `findClass`, not `loadClass`, to keep this behaviour. Deliberate exception: Tomcat uses child-first per web app to isolate library versions.
:::

:::interview[You see `ClassCastException: com.acme.Order cannot be cast to com.acme.Order`. What happened?]{level=senior}
**`Order` was loaded by two different ClassLoaders; to the JVM those are two different types even with the same name and bytecode.**

Common causes: Spring Boot DevTools (the restart loader holds app code, while an object was created before a restart or by a library caching in another loader), the same jar in the server and the app directory, plugins loading their own jars, deserializing with the wrong loader. Fix: print `obj.getClass().getClassLoader()` on both sides, run `-Xlog:class+load` to see where the class came from, remove the duplicate jar, or move the shared type up to a parent loader.
:::

:::interview[How do ClassNotFoundException and NoClassDefFoundError differ? How do you fix them?]{level=mid}
**`ClassNotFoundException` is an exception when you actively load by name and nothing is found; `NoClassDefFoundError` is an Error when a class present at compile time can't be loaded or initialized at run time.**

Steps: read the first `Caused by`; check the fully qualified name and package; confirm the jar is in the artifact you actually run (`jar tf`, `mvn dependency:tree`, `provided`/`test` scope); look for two conflicting versions of a library (a missing method usually shows as `NoSuchMethodError`); for `Could not initialize class`, find the first exception from `<clinit>` earlier in the log.
:::

:::interview[Metaspace grows after every redeploy on Tomcat. How do you investigate?]{level=senior}
**It's almost certainly a ClassLoader leak: something that outlives the app (a thread, a ThreadLocal, a JDBC driver, a shared library's cache) references an object of the old app, so the old loader and all its classes can't be unloaded.**

Investigate: `jcmd <pid> VM.classloader_stats` or `GC.class_histogram` to see the app's loader count grow; take a heap dump, find the app loader instances and look at their path to GC roots. Fix: stop threads and executors on shutdown, call `ThreadLocal.remove()`, deregister JDBC drivers, remove listeners. Tomcat's warning "appears to have started a thread... but has failed to stop it" is worth reading. Set `-XX:MaxMetaspaceSize` so the failure comes early and clearly instead of eating all the RAM.
:::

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
