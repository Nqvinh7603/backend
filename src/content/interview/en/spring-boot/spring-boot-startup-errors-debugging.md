---
title: "A Spring Boot app fails to start, or a bug happens only on staging. How do you investigate?"
level: mid
access: pro
order: 290
subtopic: boot-config
tier: extended
tags: [debugging, startup, troubleshooting]
posts: [loi-thuong-gap-spring-boot-va-cach-debug, gio-hang-va-dat-hang-spring]
related: [jpa-lazyinitializationexception-osiv, spring-boot-property-precedence-configurationproperties, spring-boot-auto-configuration-how-it-works]
quiz:
  question: "The code compiles, but at runtime a library throws `NoSuchMethodError`. What is the most common cause?"
  options:
    - "A version clash: the classpath has a different jar than at compile time"
    - "A missing `@Component`, so Spring cannot create the bean"
    - "Port 8080 is already taken by another process"
    - "The method is `private`, so Spring cannot call it through a proxy"
  answer: 0
  why: "`NoSuchMethodError` means the class loaded at runtime lacks a method the compiled code relies on, usually two versions of one library. Check the dependency tree; a missing bean fails differently."
  wrong:
    - "A missing bean fails startup with `NoSuchBeanDefinitionException`, not a `NoSuchMethodError` from a library."
    - "A taken port stops the web server from starting, with a port-in-use message. It has nothing to do with any class's methods."
    - "A proxy simply does not intercept `private` methods. `NoSuchMethodError` means the JVM cannot find the method in the loaded class."
---

## Short answer

Read the `APPLICATION FAILED TO START` block and the last `Caused by` to find the root cause. If it only fails on staging, compare config, versions and data with your own machine.

```mermaid
flowchart TD
  E["App won't start"] --> C["Read deepest Caused by"]
  C -->|"bean not found"| B["Scan, annotation, conditions"]
  C -->|"NoSuchMethodError"| V["Check dependency tree"]
  S["Bug only on staging"] --> D["Gather evidence, compare differences"]
  D --> R["Reproduce, then fix"]
```

**3 points to say:**

1. Read the last `Caused by`.
2. `NoSuchMethodError` means a version conflict.
3. Staging: gather evidence, diff, reproduce.

## 1. Finding the root cause in a startup stack trace

A failed startup usually prints several `Caused by` blocks in a row. The first is often an `UnsatisfiedDependencyException`, which only names the bean that could not be created. The reason is in the last block. For well-known failures Spring Boot also prints a separate `Description` and `Action`:

| Line in the log | Cause |
|---|---|
| `Port 8080 was already in use` | An old instance is still running |
| `required a bean of type X that could not be found` | Class outside the scan, missing annotation |
| `NoSuchMethodError` | Two versions of the same library |

## 2. `NoSuchMethodError` when the classpath has two versions

The code was compiled against the newer library, but at runtime the JVM loads an older one that lacks the method. Run `mvn dependency:tree -Dverbose` to see which dependency brings in the old version. The lasting fix is to let Spring Boot's BOM pick versions and remove the ones hand-written in `pom.xml`.

## 3. Reproducing a staging-only bug

1. Pull the logs by `traceId` and note when and how often it fails.
2. Compare profile, environment variables, versions, timezone and data. `/actuator/env` shows which source each value comes from, though the values themselves are masked by default.
3. Run that same Docker image with the staging config, and fix only once you see the bug again.

## Follow-up questions

- **Does Boot suggest a fix?** Yes, in the `Action:` section right under the description.
- **It only fails with several instances?** Usually a cache held in each instance's memory, or a job running more than once.
- **Trap:** Stop at the first exception line and you may fix the wrong bean, since that line usually just wraps the real error below.
