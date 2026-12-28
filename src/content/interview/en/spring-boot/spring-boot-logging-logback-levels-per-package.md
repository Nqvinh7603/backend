---
title: "What does Spring Boot use for logging? How do you change the log level per package?"
level: junior
access: pro
order: 250
subtopic: boot-config
tags: [logging, logback, slf4j]
posts: [logging-tap-trung-elk-va-structured-log]
related: [spring-profiles-environment-config, spring-boot-actuator-endpoints-security]
quiz:
  question: "The config has `logging.level.root=WARN` and `logging.level.com.shop.order=DEBUG`. Which `log.info(...)` line is printed?"
  options:
    - "Only the one in `com.shop.order.service.OrderService`"
    - "Only the one in `com.shop.user.UserService`"
    - "Both, because INFO is Spring Boot's default level"
    - "Neither, because root blocks everything below WARN"
  answer: 0
  why: "A package level applies to its sub-packages and beats the root level. `com.shop.order` is at DEBUG, so INFO is printed; `com.shop.user` follows root at WARN, so INFO is dropped."
  wrong:
    - "`com.shop.user` has no setting of its own, so it follows root at WARN; INFO is below WARN and is dropped."
    - "INFO is the default only when nothing is set. Here root was changed to WARN."
    - "The more specific setting beats root: `com.shop.order` is at DEBUG, so INFO is still printed."
---

## Short answer

Code calls the SLF4J API, and Logback does the work underneath by default; it comes with the starters. Logs go to the console at INFO and above. To change one package, set `logging.level.<package>`.

| Level | Used for |
|---|---|
| `ERROR` | Failures someone must handle |
| `WARN` | Unusual, but the app keeps running |
| `INFO` | Main business milestones (default) |
| `DEBUG`, `TRACE` | Detail while investigating |

**3 points to say:**

1. SLF4J is the API, Logback the implementation.
2. Default is INFO, written to the console.
3. `logging.level.<package>` sets a level per package.

## 1. A package's `logging.level` beats the root level

You add `log.debug(...)` to `OrderService`, restart, and the line never shows up in the console. The default level is INFO, and DEBUG is below it, so the line is dropped. Lower the level for the package you are looking at:

```yaml
logging:
  level:
    root: WARN
    com.shop.order: DEBUG
    org.hibernate.SQL: DEBUG     # prints SQL statements
```

The `com.shop.order` line also covers sub-packages such as `com.shop.order.service`. A package with no line of its own, like `com.shop.user`, follows root and prints only WARN and ERROR.

## 2. Log with `{}` placeholders and pass the exception last

```java
private static final Logger log = LoggerFactory.getLogger(OrderService.class);

log.info("Order {} created for user {}", orderId, userId);
log.error("Payment failed for order {}", orderId, ex);   // ex last, to print the stack trace
```

When the level is off, SLF4J never builds the string. With `"Order " + orderId`, Java builds it every time before making the call. Keep passwords, tokens and card numbers out of the logs.

## 3. `logback-spring.xml` covers what properties can't

Levels, log files and patterns all have properties. So does JSON output: since Boot 3.4 it takes just `logging.structured.format.console=ecs`. You need the XML file for several separate appenders, or for settings that differ by profile with `<springProfile>`.

## Follow-up questions

- **Can you change a level while the app runs?** Yes, send a `POST` to `/actuator/loggers/<package>`. A restart brings back the level from the config file.
- **How do you log to a file?** Set `logging.file.name`; by default only the console is used.
- **Trap:** Turning on DEBUG for root in prod makes every library log too, which slows the app and can put customer data in the logs. Enable it for the package you need, then turn it off.
