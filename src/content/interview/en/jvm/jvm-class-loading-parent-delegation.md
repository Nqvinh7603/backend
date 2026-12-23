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

A class is **loaded the first time it's used**. **Parent delegation**: a classloader **asks its parent first**, so core classes like `String` always come from the JDK.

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

## 1. How does delegation work?

Like requesting paperwork: the clerk asks the supervisor first and only handles it if the supervisor can't.

- **Bootstrap** loads core classes (`java.base`).
- **Platform** loads JDK extensions.
- **Application** loads your classes from the classpath.

Tomcat deliberately reverses it (child first) so each webapp can use its own library versions.

## 2. When does a static block run?

Exactly **once**, the first time the class is really used: `new`, a static method call, reading a static field (not a constant), `Class.forName`.

```java
class Config { static { System.out.println("init"); } }
new Config();   // prints "init"
new Config();   // prints nothing
```

## 3. Why `Order cannot be cast to Order`?

The JVM identifies a class by **(full name, the classloader that loaded it)**. Two loaders loading `com.acme.Order` create **two different types**.

- Common causes: the JAR is in both the webapp and `tomcat/lib`; DevTools restarts.
- Debug: print `obj.getClass().getClassLoader()` on both sides.
- Fix: remove the duplicate JAR and put shared classes in the parent loader.

## Follow-up questions

- **`ClassNotFoundException` vs `NoClassDefFoundError`?** The first: dynamic loading can't find the class; the second: present at compile time, missing at runtime, or its static init failed before.
- **Does reading `static final int X = 5` run the static block?** No, the compiler copied the constant into the caller.
- **Trap:** "All classes load at startup." The JVM loads on demand; `-verbose:class` shows when each class loads.
