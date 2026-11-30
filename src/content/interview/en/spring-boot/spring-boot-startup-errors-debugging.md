---
title: "A Spring Boot app fails to start, or a bug happens only on staging. How do you investigate?"
level: mid
access: pro
order: 340
subtopic: boot-config
tags: [debugging, startup, troubleshooting]
posts: [loi-thuong-gap-spring-boot-va-cach-debug, gio-hang-va-dat-hang-spring]
related: [jpa-lazyinitializationexception-osiv, spring-boot-property-precedence-configurationproperties, spring-boot-auto-configuration-how-it-works]
---

## Short answer

Read the **deepest "Caused by"** in the stack trace and the **`APPLICATION FAILED TO START`** block Boot prints: that is the root cause. Common startup failures: port already taken, missing bean, library version conflicts, table names that clash with SQL keywords. For a bug that only shows on staging, **compare systematically** what differs: config, data, versions, infrastructure, load.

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

## Summary

- Read the last "Caused by" and the `APPLICATION FAILED TO START` block.
- Missing bean: package scan, annotations, conditions.
- `NoSuchMethodError`: version conflict, check the dependency tree.
- Staging-only bug: gather evidence, diff, reproduce.

## Follow-up questions

- **Does Boot suggest fixes?** Yes. The failure analyzer prints an "Action:" section right below the error; read it first.
- **A bug that only appears with several instances?** Usually local state (in-memory cache) or a job running twice.
- **Prevention?** Follow 12-factor: the same image everywhere, only config differs.
- **Trap:** "The first exception line is enough." The first line is usually a wrapper (`BeanCreationException`); the real cause is the deepest "Caused by".
