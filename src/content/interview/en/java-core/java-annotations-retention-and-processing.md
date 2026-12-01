---
title: "What values does @Retention have? How does an annotation processor (like Lombok) differ from reflection?"
level: mid
access: pro
order: 920
subtopic: reflection-annotations
tags: [annotation, annotation-processor, lombok]
posts: [reflection-annotation-va-annotation-processor]
related: [java-reflection-uses-and-costs, spring-jdk-dynamic-proxy-vs-cglib]
quiz:
  question: "You write `@Audit` without `@Retention` and put it on a method, but the Spring aspect never sees it. Why?"
  options:
    - "The default is `CLASS`: kept in the `.class` but invisible to reflection"
    - "The default is `SOURCE`: the annotation is dropped at compile time"
    - "Spring only reads annotations that carry `@Inherited`"
    - "Custom annotations need an annotation processor to work"
  answer: 0
  why: "The default retention is `CLASS`, not `SOURCE`; it is in the bytecode but runtime reflection cannot see it. Spring needs `@Retention(RUNTIME)`."
---

## Short answer

`@Retention` decides **how long an annotation lives**: `SOURCE`, `CLASS` (the default) or `RUNTIME`. An **annotation processor runs at compile time** and generates new files; **reflection runs at runtime**; Lombok is the exception and edits `javac`'s AST directly.

```mermaid
flowchart TD
  A["File .java"] -->|"javac runs processors"| P["New generated files<br/>MapStruct, Dagger"]
  A -->|"SOURCE dropped"| B["File .class"]
  B -->|"CLASS stops here"| C["JVM loads class"]
  C -->|"only RUNTIME remains"| R["Reflection: Spring, Jackson"]
```

**3 points to say:**

1. **`SOURCE`** is gone after compiling, **`CLASS`** (default) is in the `.class` but invisible to reflection, **`RUNTIME`** is readable; Spring needs `RUNTIME`.
2. An **annotation processor** runs inside `javac` and generates new files at no runtime cost; **reflection** reads at runtime and has a cost.
3. **Lombok** edits the AST through internal `javac` APIs, so JDK upgrades often break it; an annotation is just metadata, something must read it.

## 1. How do the three `@Retention` values differ?

| Value | In `.class`? | Visible to reflection? | Example |
|---|---|---|---|
| `SOURCE` | No | No | `@Override`, Lombok |
| `CLASS` (default) | Yes | No | bytecode tools |
| `RUNTIME` | Yes | Yes | `@Transactional`, `@Entity` |

## 2. How does an annotation processor differ from reflection?

- **Annotation processor**: runs inside `javac`, reads annotations and **generates new files** (MapStruct, Dagger, Hibernate metamodel). Through the standard API it cannot modify existing classes.
- **Reflection**: reads annotations while running (Spring, Jackson). Has a runtime cost.
- **Lombok**: uses internal `com.sun.tools.javac.*` APIs to **modify the AST** (syntax tree), a kind of hack.

## 3. Your own annotation isn't picked up by Spring: what do you check?

```java
@Target({ElementType.METHOD, ElementType.TYPE})
@Retention(RetentionPolicy.RUNTIME)   // forget this → CLASS → reflection can't see it
public @interface Audited { String action() default ""; }
```

1. `@Retention(RUNTIME)` is present and `@Target` matches where you put it.
2. The bean is Spring-managed (calling `new` means no proxy, no aspect).
3. Reading on a CGLIB proxy: use `AnnotationUtils.findAnnotation`/`AnnotatedElementUtils`, not `getAnnotation` on the proxy class.
4. No self-invocation (calls within the same class skip the proxy).

## 4. How far does `@Inherited` reach?

Only for annotations **on a class**, and only from superclass to subclass. Annotations on interfaces or methods are not "inherited" through `getAnnotation`. Spring makes up for it with `findAnnotation`/`MergedAnnotations`, which also search interfaces and overridden methods.

## Follow-up questions

- **Why do JDK upgrades often break Lombok?** Internal `javac` classes change between releases, and since Java 16 strong encapsulation blocks access; old versions throw `IllegalAccessError` or don't generate getters. Upgrade Lombok and declare it in `annotationProcessorPaths`.
- **What do you gain from compile-time generated code?** Early errors, no runtime cost, native-image friendly.
- **Can you use less Lombok?** Records for immutable DTOs.
- **Trap:** "The annotation itself does something." A processor, framework or aspect has to read it.
