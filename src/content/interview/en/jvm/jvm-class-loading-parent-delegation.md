---
title: "How is a class loaded? What is the parent delegation model and why is it needed?"
level: mid
access: free
order: 140
subtopic: jvm-internals
tags: [classloader, class-loading]
posts: [jvm-vung-nho-va-classloader]
related: [jvm-runtime-memory-areas, java-outofmemoryerror-types-memory-leak]
quiz:
  question: "In Tomcat you hit `ClassCastException: Order cannot be cast to Order`, with the same fully qualified name. Why?"
  options:
    - "The two `Order` classes live in different packages"
    - "A class is identified by name + classloader, so these are two classes"
    - "Type erasure drops the type information of `Order` at runtime"
    - "`Order`'s static block has not run, so it is not initialized"
  answer: 1
  why: "The JVM identifies a class by its full name plus the classloader that loaded it. Tomcat is child-first per webapp, so one class loaded in two places becomes two types that cannot be cast."
  wrong:
    - "Different packages would mean different full names, and here the names are identical."
    - "Type erasure only drops generic arguments, like `Order` in `List<Order>`. The class `Order` itself is still there at runtime."
    - "The JVM runs the static block before it creates the first object. A failure there gives `ExceptionInInitializerError`, not a cast error."
---

## Short answer

The JVM loads a class when code needs it. Under parent delegation a classloader asks its parent before searching itself, so core classes like `String` always come from the JDK.

```mermaid
flowchart TD
  A["Application loader<br/>needs class X"] -->|"ask parent first"| P["Platform loader"]
  P -->|"ask parent first"| B["Bootstrap loader<br/>java.base"]
  B -->|"found: core class"| S["Load from the JDK"]
  B -->|"not found"| C["Child loader loads it<br/>from the classpath"]
```

**3 points to say:**

1. Load, verify, run the static block once.
2. Ask the parent first to protect core classes.
3. Class identity = name + classloader.

## 1. The order parent delegation searches for a class

The first time `new Order()` runs, the JVM hands the class name to the application loader. That loader asks the platform loader, which asks bootstrap, the one holding the core classes in `java.base`. Neither has `Order`, so the application loader now searches your classpath.

Because of that detour, a stray `java/lang/String.class` on the classpath can't replace the JDK's `String`. Tomcat flips the order for each webapp and looks in `WEB-INF` first, which lets two apps use two versions of the same library. JDK classes still come from the JDK.

## 2. The static block runs once, at class initialization

```java
class Config { static { System.out.println("init"); } }
new Config();   // prints "init"
new Config();   // prints nothing
```

The static block runs on the first real use. Calling a static method, reading a static field that isn't a constant, or `Class.forName("Config")` counts as use too.

## 3. `ClassCastException` when two classloaders load one class

This error appears when two loaders have both loaded `com.acme.Order`. The JVM tells classes apart by full name plus the loader that loaded them, so to it these are two different types.

Print `getClassLoader()` for the class on each side, and the two loaders show up. The usual cause is a JAR sitting in both the webapp and `tomcat/lib`; remove one copy. On a dev machine, a DevTools restart can cause it as well.

## Follow-up questions

- **`ClassNotFoundException` vs `NoClassDefFoundError`?** The first: loading by name found nothing. The second: the class was there at compile time but is missing at runtime, or its static block failed earlier.
- **Does reading `static final int X = 5` run the static block?** No, the compiler already copied the 5 to where it is used.
- **Trap:** If you believe every class loads at startup, a clean start looks like proof that nothing is missing. A missing JAR may only surface on the first request that needs it. `-verbose:class` shows the loading order.
