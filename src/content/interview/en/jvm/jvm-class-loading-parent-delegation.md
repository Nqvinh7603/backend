---
title: "How is a class loaded? What is the parent delegation model and why is it needed?"
level: mid
access: pro
order: 120
subtopic: jvm-internals
tags: [classloader, class-loading]
posts: [jvm-vung-nho-va-classloader]
related: [jvm-runtime-memory-areas, java-outofmemoryerror-types-memory-leak]
---

## Short answer

Classes are **loaded lazily**, on first use, in three phases: **loading** (read bytecode, create the `Class`), **linking** (verify, allocate static fields, resolve references) and **initialization** (run static blocks). **Parent delegation**: a classloader **asks its parent first** and only then loads itself, so core classes like `java.lang.String` are **always loaded by the bootstrap loader**, never replaced and never loaded twice.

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

## Summary

- Lazy loading: loading → linking → initialization.
- Static blocks run once, at first initialization.
- Delegation: parent first, protecting core classes.
- Class identity = name + classloader.

## Follow-up questions

- **Does reading `static final int X = 5` trigger initialization?** No, the compiler inlines the constant at the use site.
- **What if static init fails once?** The class is marked broken; every later use throws `NoClassDefFoundError: Could not initialize class`.
- **Trap:** "All classes are loaded at startup." The JVM loads lazily; `-verbose:class` shows which class loads when.
