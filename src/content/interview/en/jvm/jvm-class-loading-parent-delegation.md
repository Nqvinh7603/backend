---
title: "How is a class loaded? What is the parent delegation model and why is it needed?"
level: mid
access: pro
order: 40
tags: [classloader, class-loading]
posts: [jvm-vung-nho-va-classloader]
related: [jvm-runtime-memory-areas, java-outofmemoryerror-types-memory-leak]
---

## Short answer

Classes are loaded lazily, on first use, in three phases: **loading** (a classloader finds and reads the bytecode and creates the `Class`), **linking** (verify the bytecode, prepare: allocate static fields with default values, resolve symbolic references) and **initialization** (run `<clinit>`: static assignments and static blocks). A static block runs exactly once, when the class is first initialised: `new`, a static method call, reading a static field that isn't a compile-time constant, or `Class.forName`. Parent delegation: a classloader asks its parent first and only then loads itself, so core classes like `java.lang.String` are always loaded by the bootstrap loader, can't be replaced, and aren't loaded twice.

## Deep dive

Hierarchy: Bootstrap (`java.base`) → Platform → Application (classpath) → custom loaders (Tomcat webapps, plugins).

### ClassCastException: com.acme.Order cannot be cast to com.acme.Order
A class's runtime identity is (fully qualified name, defining classloader). Two loaders loading `com.acme.Order` produce two distinct types that can't be cast to each other. Typical causes: the JAR sits in both `WEB-INF/lib` and `tomcat/lib`, Spring Boot DevTools (restart classloader) with objects coming from a shared cache, plugin systems, or deserialisation in a different loader. Debug by logging `obj.getClass().getClassLoader()` on both sides; fix by putting shared classes in a parent loader and removing duplicate JARs.

### ClassNotFoundException vs NoClassDefFoundError
| | `ClassNotFoundException` | `NoClassDefFoundError` |
|---|---|---|
| Kind | checked exception | `Error` |
| When | dynamic loading (`Class.forName`, `loadClass`) finds nothing | class existed at compile time but is missing at runtime, or its static init failed earlier |
| Fix | check the name, dependencies, classpath | `mvn dependency:tree` for version conflicts; find the first `ExceptionInInitializerError` in the log |

Delegation is broken on purpose: Tomcat loads webapp classes first (child-first) so each app can use its own library versions; SPIs like JDBC use the thread context classloader so core classes can reach implementations on the classpath.

## Tips & follow-ups

- Follow-up: "Does reading `static final int X = 5` trigger initialisation?" → no, the compiler inlines constants at the use site.
- Bonus points: once static init fails, the class is marked broken; every later use throws `NoClassDefFoundError: Could not initialize class`.
- `Class.forName(name)` initialises the class; `loader.loadClass(name)` only loads it without running static blocks.
- **Common misconception:** "all classes are loaded at startup". The JVM loads lazily; use `-verbose:class` to see what loads when.
