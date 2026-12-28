---
title: "What values does @Retention have? How does an annotation processor (like Lombok) differ from reflection?"
level: mid
access: pro_only
order: 920
subtopic: reflection-annotations
tier: extended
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
  wrong:
    - "`SOURCE` must be declared explicitly; with nothing declared the annotation is still written to the `.class` file."
    - "`@Inherited` only lets subclasses inherit a class-level annotation; it does not decide runtime visibility."
    - "The aspect reads annotations by reflection at runtime, no processor needed; what is missing is `@Retention(RUNTIME)`."
---

## Short answer

`@Retention` decides how far an annotation is kept. `SOURCE` is dropped at compile time, `CLASS` (the default) stays in the class file but reflection can't read it, and `RUNTIME` can be read while the app runs.

```mermaid
flowchart TD
  A["File .java"] -->|"javac runs processors"| P["New generated files<br/>MapStruct, Dagger"]
  A -->|"SOURCE dropped"| B["File .class"]
  B -->|"CLASS stops here"| C["JVM loads class"]
  C -->|"only RUNTIME remains"| R["Reflection: Spring, Jackson"]
```

**3 points to say:**

1. Spring needs `@Retention(RUNTIME)`.
2. An annotation processor generates code at compile time.
3. An annotation does nothing by itself; something must read it.

## 1. The three `@Retention` levels, from .java file to runtime

When `javac` meets `@Override`, it checks that the method really overrides something and then drops the annotation, leaving no trace in the `.class` file. `@Transactional` has to survive until the app is running, because that is when Spring reads it to open a transaction.

| Level | Readable at runtime? | Example |
|---|---|---|
| `SOURCE` | No | `@Override`, Lombok's `@Getter` |
| `CLASS` (default) | No | bytecode tools |
| `RUNTIME` | Yes | `@Transactional`, `@Entity` |

## 2. The aspect never runs because `RUNTIME` is missing

```java
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME) // forget this and Spring can't see it
public @interface Audited { }
```

If `RUNTIME` is there and the aspect still stays silent, check two more things. The object must be created by Spring; one you `new` yourself has no proxy. Calls between methods of the same class don't go through the proxy either.

## 3. Annotation processors run in `javac`, reflection runs in your app

MapStruct and Dagger are annotation processors: they read annotations during compilation and generate new Java files. At runtime only ordinary method calls are left, and a wrong mapping usually shows up in the build.

Spring and Jackson use reflection. They read annotations once the app is running, which adds startup time.

Lombok is invoked as a processor too, but it edits `javac`'s syntax tree directly to add getters and constructors to the existing class.

## Follow-up questions

- **Why does upgrading the JDK often break Lombok?** It uses `javac` internals, which can change in a new JDK. Upgrade Lombok at the same time.
- **Can you use less Lombok?** Immutable DTOs can be `record`s.
- **Trap:** Many people remember the default as `SOURCE`. It is `CLASS`, so you can see the annotation in the class file while reflection returns `null`.
