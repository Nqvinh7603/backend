---
title: "A Spring Boot app fails to start, or a bug happens only on staging. How do you investigate?"
level: mid
access: pro
order: 240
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

Read the **deepest "Caused by"** and the **`APPLICATION FAILED TO START`** block: that's the root cause. For errors only on staging, **compare systematically** config, data, versions.

```mermaid
flowchart TD
  E["App won't start"] --> C["Read deepest Caused by"]
  C -->|"bean not found"| B["Scan, annotation, conditions"]
  C -->|"NoSuchMethodError"| V["Check dependency tree"]
  S["Bug only on staging"] --> D["Gather evidence, compare differences"]
  D --> R["Reproduce, then fix"]
```


**3 points to say:**

1. Read the last "Caused by".
2. `NoSuchMethodError` means a version conflict.
3. Staging: gather evidence, diff, reproduce.

## 1. Common startup errors?

Like a car that won't start: the first warning light only says "something's wrong"; you have to trace down to know whether it's fuel or a spark plug.

| Symptom | Cause |
|---|---|
| `Port 8080 was already in use` | An old instance is still running |
| `required a bean of type X that could not be found` | Class outside the scan, missing annotation |
| `NoSuchMethodError` | Two versions of the same library |

## 2. It compiles, yet `NoSuchMethodError`?

The runtime classpath **differs** from compile time: two versions of a library, and the old one wins. Check `mvn dependency:tree -Dverbose`, and let **Spring Boot's BOM** manage versions.

## 3. An error only on staging?

1. **Gather evidence**: logs with `traceId`, timing, frequency.
2. **Diff**: profile, environment variables (`/actuator/env`), versions, real data, timezone.
3. **Reproduce**: the same Docker image with staging config.

## Follow-up questions

- **Does Boot suggest a fix?** Yes, the "Action:" section right under the error.
- **Only fails with several instances?** Usually in-memory caches or duplicate jobs.
- **Trap:** "Reading the first exception line is enough." The first line is usually just the wrapper.
