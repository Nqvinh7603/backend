---
title: "What values does @Retention have? How does an annotation processor (like Lombok) differ from reflection?"
level: mid
access: pro
order: 1110
tags: [annotation, annotation-processor, lombok]
posts: [reflection-annotation-va-annotation-processor]
related: [java-reflection-uses-and-costs, spring-jdk-dynamic-proxy-vs-cglib]
---

## Short answer

`@Retention` decides how long an annotation lives: `SOURCE` (source only, dropped by the compiler, like `@Override`), `CLASS` (the default; kept in the `.class` file but invisible to reflection) and `RUNTIME` (visible via reflection, which is what Spring needs). An annotation processor runs at compile time inside `javac`, reading annotations to generate new files (MapStruct, Dagger, the Hibernate metamodel); reflection runs at runtime. Lombok is special: it modifies `javac`'s AST directly through internal APIs instead of just generating new files.

## Deep dive

### A custom annotation isn't picked up by Spring: what to check
```java
@Target({ElementType.METHOD, ElementType.TYPE})
@Retention(RetentionPolicy.RUNTIME)     // forget this → CLASS → invisible to reflection
@Documented
public @interface Audited { String action() default ""; }
```
1. `@Retention(RUNTIME)` and a `@Target` matching where you put it.
2. Is the bean really Spring-managed (calling `new` means no proxy, no aspect)?
3. Reading through a CGLIB proxy: use `AnnotationUtils.findAnnotation`/`AnnotatedElementUtils` rather than `getAnnotation` on the proxy class.
4. Self-invocation: calling a method within the same class bypasses the proxy.

### @Inherited
It only works for annotations on **classes**, and only from superclass to subclass. Annotations on interfaces or on methods are not "inherited" via `getAnnotation`. Spring compensates with `findAnnotation`/`MergedAnnotations`, which also search interfaces and overridden methods.

### Why JDK upgrades so often break Lombok
Lombok relies on internal `com.sun.tools.javac.*` APIs to rewrite the AST. Any JDK release may change those classes, and since Java 16 strong encapsulation blocks access, so an old Lombok fails with errors like `IllegalAccessError` or silently generates no getters. Fix: upgrade Lombok to a version supporting the target JDK and declare it in `annotationProcessorPaths`.

## Tips & follow-ups

- Bonus points: the standard processor API can't modify existing classes, only generate new files; Lombok is the "hack" exception.
- Follow-up: "Why prefer compile-time generation?" → earlier errors, no runtime cost, native-image friendly.
- Records can replace part of Lombok for immutable DTOs.
- **Common misconception:** an annotation does something on its own. It's just metadata; a processor, framework or aspect has to read it.
