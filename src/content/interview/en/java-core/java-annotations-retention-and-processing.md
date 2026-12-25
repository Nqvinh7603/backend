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

`@Retention` decides **how long an annotation lives**: `SOURCE` is dropped at compile time, `CLASS` (the default) is in the class file but **can't be read at runtime**, `RUNTIME` can be read.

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

## 1. How do the three levels differ?

Like sticky notes on a document: some are peeled off before printing, some are printed but nobody reads them, some the recipient can read.

| Level | Readable at runtime? | Example |
|---|---|---|
| `SOURCE` | No | `@Override`, Lombok |
| `CLASS` (default) | No | bytecode tools |
| `RUNTIME` | Yes | `@Transactional`, `@Entity` |

## 2. Spring ignores your custom annotation: what do you check?

```java
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME) // forget this and Spring can't see it
public @interface Audited { }
```

- The object must be created by Spring; with `new` there is no aspect.
- A call inside the same class skips Spring's proxy.

## 3. How does an annotation processor differ from reflection?

- **Processor** (MapStruct, Dagger): runs at compile time, generates new files, costs nothing at runtime.
- **Reflection** (Spring, Jackson): reads at runtime, with a cost.
- **Lombok**: edits `javac`'s syntax tree directly, so it often breaks when you upgrade the JDK.

## Follow-up questions

- **Why does upgrading the JDK often break Lombok?** It uses `javac` internals; upgrade Lombok at the same time.
- **Can you use less Lombok?** Immutable DTOs can be `record`s.
- **Trap:** "The default retention is `SOURCE`." It is `CLASS`: in the class file but unreadable at runtime.
