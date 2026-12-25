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

Code calls the **SLF4J** API, and **Logback** sits underneath by default (it comes with the starters). By default logs go to the console at **INFO**. Change the level per package with `logging.level.<package>`.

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

## 1. How do you set levels?

```yaml
logging:
  level:
    root: WARN
    com.shop.order: DEBUG
    org.hibernate.SQL: DEBUG     # prints SQL statements
```

A level set on a package applies to its sub-packages too.

## 2. How do you write a log line properly?

```java
private static final Logger log = LoggerFactory.getLogger(OrderService.class);

log.info("Order {} created for user {}", orderId, userId);
log.error("Payment failed for order {}", orderId, ex);   // ex last, to print the stack trace
```

Use `{}` placeholders instead of string concatenation: when the level is off, no string is built. Never log passwords, tokens or card numbers.

## 3. When do you need `logback-spring.xml`?

When properties are not enough: a different format, JSON output, per-profile settings with `<springProfile>`.

## Follow-up questions

- **Can you change a level while the app runs?** Yes, through the `/actuator/loggers` endpoint, with no restart.
- **How do you log to a file?** Set `logging.file.name`; by default only the console is used.
- **Trap:** "Turn on DEBUG for root in prod to make investigation easier." Log volume explodes, the app slows down and data can leak; enable it only for the package you need.
