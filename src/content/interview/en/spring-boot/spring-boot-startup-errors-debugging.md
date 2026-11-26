---
title: "A Spring Boot app fails to start, or a bug happens only on staging. How do you investigate?"
level: mid
access: pro
order: 300
tags: [debugging, startup, troubleshooting]
posts: [loi-thuong-gap-spring-boot-va-cach-debug, gio-hang-va-dat-hang-spring]
related: [jpa-lazyinitializationexception-osiv, spring-boot-property-precedence-configurationproperties, spring-boot-auto-configuration-how-it-works]
---

## Short answer

Read the last "Caused by" in the stack trace and the `APPLICATION FAILED TO START` section Boot prints, because that is the root cause. Common startup failures: port already in use, bean not found (wrong scan package, missing annotation, auto-config condition not met), library version conflicts (`NoSuchMethodError`), and SQL errors from table names that are reserved words. For bugs that only appear on staging, systematically compare what differs: config, data, versions, infrastructure, load.

## Deep dive

| Symptom | Usual cause | Fix |
|---|---|---|
| `Port 8080 was already in use` | An old instance still running, another app on the port | `lsof -i :8080` and stop it, or use another `server.port` |
| `required a bean of type X that could not be found` | Class outside the `main` class's package, missing `@Service`, bean excluded by `@Profile`/`@ConditionalOn...` | Fix the package, read the `--debug` conditions report |
| `NoSuchMethodError`/`ClassNotFoundException` at runtime | Two versions of a library, the old one wins resolution | `mvn dependency:tree -Dverbose` or `gradle dependencyInsight`; let Boot's BOM manage versions |
| SQL syntax error creating table `order`/`user` | Name is an SQL reserved word | `@Table(name = "orders")` |

A `NoSuchMethodError` even though the code compiles means the runtime classpath differs from compile time: check the actual jars in the fat jar (`jar tf app.jar | grep lib-name`), check shaded dependencies, and check whether the base image adds jars to the classpath.

For staging-only bugs, work in this order:

1. Gather evidence: logs with `traceId`, metrics, timing, frequency. Don't guess.
2. Diff the environments: profiles and env vars (`/actuator/env`), artifact version (`/actuator/info`), schema and real data (nulls, unicode, volume), timezone/locale, network (proxy, TLS, DNS), instance count (race conditions, local caches).
3. Reproduce as closely as possible: run the same Docker image with staging config, Testcontainers with an anonymised data copy.
4. Temporarily increase observability: change log levels via `/actuator/loggers` instead of redeploying.

## Tips & follow-ups

- Follow-up: Boot's failure analyzers print an "Action:" hint right under the error; read it first.
- Scoring point: bugs that appear only with multiple instances usually mean local state or duplicated jobs.
- Keep environments uniform per 12-factor: the same image everywhere, only config differs.
- **Common misconception:** "the first exception line is enough". It is usually a wrapper (`BeanCreationException`); the real cause is the deepest "Caused by".
