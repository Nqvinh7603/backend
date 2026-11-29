---
title: "What values does @Retention have? How does an annotation processor (like Lombok) differ from reflection?"
level: mid
access: pro
order: 820
subtopic: reflection-annotations
tags: [annotation, annotation-processor, lombok]
posts: [reflection-annotation-va-annotation-processor]
related: [java-reflection-uses-and-costs, spring-jdk-dynamic-proxy-vs-cglib]
---

## Short answer

`@Retention` decides **how long an annotation lives**: `SOURCE` (gone after compiling), `CLASS` (the default, in the `.class` file but invisible to reflection), `RUNTIME` (readable by reflection, what Spring needs). **Annotation processors run at compile time** and generate new files; **reflection runs at runtime**. Lombok is the exception: it edits `javac`'s AST directly.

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

## Summary

- `SOURCE` / `CLASS` (default) / `RUNTIME`; Spring needs `RUNTIME`.
- Processor: compile time, generates new files. Reflection: runtime.
- Lombok edits the AST via internal APIs, so it often breaks on JDK upgrades.
- An annotation is just metadata; something has to read it.

## Follow-up questions

- **Why do JDK upgrades often break Lombok?** Internal `javac` classes change between releases, and since Java 16 strong encapsulation blocks access; old versions throw `IllegalAccessError` or don't generate getters. Upgrade Lombok and declare it in `annotationProcessorPaths`.
- **What do you gain from compile-time generated code?** Early errors, no runtime cost, native-image friendly.
- **Can you use less Lombok?** Records for immutable DTOs.
- **Trap:** "The annotation itself does something." A processor, framework or aspect has to read it.
