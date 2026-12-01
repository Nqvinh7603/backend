---
title: "How is a class loaded? What is the parent delegation model and why is it needed?"
level: mid
access: pro
order: 120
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
---

## Short answer

Classes are **loaded lazily** on first use, through three phases: **loading → linking → initialization**. **Parent delegation**: a classloader **asks its parent first** before loading itself, so core classes like `java.lang.String` are **always loaded by the bootstrap loader**, never replaced or loaded twice.

```mermaid
flowchart TD
  A["Application loader<br/>needs class X"] -->|"ask parent first"| P["Platform loader"]
  P -->|"ask parent first"| B["Bootstrap loader<br/>java.base"]
  B -->|"found: core class"| S["Load from the JDK"]
  B -->|"not found"| C["Child loader loads it<br/>from the classpath"]
```

**3 points to say:**

1. **Lazy loading**: **loading** (read bytecode) → **linking** (verify, prepare, resolve) → **initialization** (static blocks, run once).
2. **Delegation** asks the parent first and **protects core classes**; Tomcat (child-first) and SPI such as JDBC break it on purpose.
3. **Class identity = name + classloader**, which is why you can get `Order cannot be cast to Order`.

## 1. What do the three loading phases involve?

- **Loading**: the classloader finds and reads the bytecode and creates a `Class` object.
- **Linking**:
  - verify: check the bytecode is valid;
  - prepare: allocate static fields with default values;
  - resolve: turn symbolic references into real ones.
- **Initialization**: run `<clinit>`, i.e. static assignments and static blocks.

## 2. When does a static block run?

Exactly **once**, when the class is first initialized:
- `new`;
- calling a static method;
- reading a static field that is **not** a compile-time constant;
- `Class.forName(name)`.

`loader.loadClass(name)` only loads; it does **not** run static blocks yet.

## 3. What do the hierarchy and delegation look like?

**Bootstrap** (`java.base`) → **Platform** → **Application** (classpath) → custom loaders (Tomcat webapps, plugins).

Deliberately breaking delegation:
- **Tomcat** loads webapp classes first (child-first) so each app can use its own library versions.
- **SPIs like JDBC** use the thread context classloader so core classes can call implementations on the classpath.

## 4. Why "`Order cannot be cast to Order`"?

A class's runtime identity is **(fully qualified name, the classloader that loaded it)**. Two loaders loading `com.acme.Order` create **two different types**.

- **Common causes**: the JAR is in both `WEB-INF/lib` and `tomcat/lib`; Spring Boot DevTools (restart classloader) with objects from a shared cache; plugin systems; deserializing in another loader.
- **Debug**: log `obj.getClass().getClassLoader()` on both sides.
- **Fix**: put shared classes in the parent loader, remove duplicate JARs.

## 5. `ClassNotFoundException` vs `NoClassDefFoundError`?

| Criterion | `ClassNotFoundException` | `NoClassDefFoundError` |
|---|---|---|
| Kind | checked exception | `Error` |
| When | dynamic loading (`Class.forName`, `loadClass`) finds nothing | present at compile time but missing at runtime, or static init failed earlier |
| Handling | check the name, dependencies, classpath | `mvn dependency:tree` for version conflicts; find the first `ExceptionInInitializerError` in the log |

## Follow-up questions

- **Does reading `static final int X = 5` trigger initialization?** No, the compiler inlines the constant at the use site.
- **What if static init fails once?** The class is marked broken; every later use throws `NoClassDefFoundError: Could not initialize class`.
- **Trap:** "All classes are loaded at startup." The JVM loads lazily; `-verbose:class` shows which class loads when.
