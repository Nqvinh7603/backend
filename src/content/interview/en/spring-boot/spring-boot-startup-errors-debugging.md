---
title: "A Spring Boot app fails to start, or a bug happens only on staging. How do you investigate?"
level: mid
access: pro
order: 240
subtopic: boot-config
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
---

## Short answer

Read the **deepest "Caused by"** and the **`APPLICATION FAILED TO START`** block: that is the root cause. For a bug that only happens on staging, **systematically compare** what differs: config, data, versions, infrastructure, load.

```mermaid
flowchart TD
  E["App won't start"] --> C["Read deepest Caused by"]
  C -->|"bean not found"| B["Scan, annotation, conditions"]
  C -->|"NoSuchMethodError"| V["Check dependency tree"]
  S["Bug only on staging"] --> D["Gather evidence, compare differences"]
  D --> R["Reproduce, then fix"]
```

**3 points to say:**

1. Read the **last "Caused by"** and the **`APPLICATION FAILED TO START`** block; common causes: port in use, missing bean, version clash.
2. Bean not found: package scan, annotation, conditions; **`NoSuchMethodError`**: a **version conflict**, check the dependency tree.
3. Staging-only bugs: **gather evidence → compare differences → reproduce**, no guessing.

## 1. Which startup errors are common, and how do you fix them?

| Symptom | Cause | Fix |
|---|---|---|
| `Port 8080 was already in use` | An old instance is still running | `lsof -i :8080` and stop it, or change `server.port` |
| `required a bean of type X that could not be found` | Class outside the `main` class's package, missing `@Service`, excluded by `@Profile`/conditions | Fix the package, read the condition report (`--debug`) |
| `NoSuchMethodError`/`ClassNotFoundException` | Two versions of a library, the old one wins | `mvn dependency:tree -Dverbose`, `gradle dependencyInsight`; let Boot's BOM manage versions |
| SQL error creating table `order`/`user` | Clashes with a SQL keyword | `@Table(name = "orders")` |

## 2. The code compiles, yet `NoSuchMethodError`?

The runtime classpath **differs** from the compile classpath. Check:

- The real jars in the fat jar: `jar tf app.jar | grep lib-name`.
- **Shaded** dependencies (repackaged inside another library).
- Whether the base image adds jars to the classpath.

## 3. A bug only on staging: what steps do you follow?

1. **Gather evidence**: logs with a `traceId`, metrics, timing, frequency. Don't guess.
2. **Diff the environments**: profiles and env vars (`/actuator/env`), versions (`/actuator/info`), real data (nulls, unicode, volume), timezone/locale, network (proxy, TLS, DNS), instance count.
3. **Reproduce as closely as possible**: the same Docker image with staging config; Testcontainers with an anonymized copy of the data.
4. **Add observability temporarily**: change log levels via `/actuator/loggers` instead of redeploying.

## Follow-up questions

- **Does Boot suggest fixes?** Yes. The failure analyzer prints an "Action:" section right below the error; read it first.
- **A bug that only appears with several instances?** Usually local state (in-memory cache) or a job running twice.
- **Prevention?** Follow 12-factor: the same image everywhere, only config differs.
- **Trap:** "The first exception line is enough." The first line is usually a wrapper (`BeanCreationException`); the real cause is the deepest "Caused by".
