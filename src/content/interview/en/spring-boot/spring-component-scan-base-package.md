---
title: "How does component scanning work? Why does Spring say a bean is missing even though the class has @Service?"
level: junior
access: free
order: 130
subtopic: ioc-beans
tags: [component-scan, bean, spring-boot]
posts: [spring-boot-auto-configuration-va-vong-doi, ioc-va-dependency-injection]
related: [springbootapplication-and-starters, spring-component-vs-bean-annotation, custom-spring-boot-starter-auto-configuration]
quiz:
  question: "The main class is in `com.shop.app`, and `PaymentService` with `@Service` is in `com.shop.payment`. Startup says the bean is not found. Why?"
  options:
    - "`@Service` is not scanned, only `@Component` is"
    - "The `PaymentService` class is missing `@Autowired`"
    - "Scanning starts at `com.shop.app` and goes down; `com.shop.payment` is outside"
    - "Beans in other packages must be declared in `application.yml`"
  answer: 2
  why: "Spring Boot scans from the package of the `@SpringBootApplication` class downward. `@Service` is a `@Component`, so it is scanned when in range; fix it by moving the main class up to `com.shop`."
  wrong:
    - "`@Service` itself carries `@Component`, so it is scanned just the same when it is in range."
    - "`@Autowired` marks where to inject; it does not register a class as a bean. `@Service` plus scanning does that."
    - "Beans are not declared in `application.yml`. For another package, move the main class up to `com.shop` or set `scanBasePackages`."
---

## Short answer

**Component scan** finds classes with `@Component` (`@Service`, `@Repository`…) and makes beans. Boot **scans from the main class's package downward**; a "bean not found" usually means the class sits **outside**.

```mermaid
flowchart TD
  A["com.shop.Application<br/>@SpringBootApplication"] -->|"scans down"| O["com.shop.order"]
  A -->|"scans down"| P["com.shop.payment"]
  X["com.common.AuditService"] -->|"out of range"| N["No bean found"]
```


**3 points to say:**

1. Scanning finds annotated classes and makes beans.
2. Only the main class's package and below.
3. Shared libraries use auto-configuration.

## 1. What is the default scan range?

Like roll call in a classroom: the teacher only calls their own students; a student from next door isn't counted even if present.

```text
com.acme.shop.ShopApplication      ← @SpringBootApplication
com.acme.shop.order.OrderService   ← scanned
com.acme.common.IdGenerator        ← NOT scanned
```

## 2. How do you fix it?

In order of preference:

- **Move the main class** up to the root package (`com.acme`).
- **`@Import(IdGenerator.class)`** when you only need a few classes.
- **`scanBasePackages = "com.acme"`** when you really need a wider scan.

## 3. Should shared libraries rely on scanning?

**No.** Forcing services into the right package is a hidden constraint. Libraries should use **auto-configuration**: add the dependency and it works, still overridable.

## Follow-up questions

- **Adding `@ComponentScan` next to `@SpringBootApplication`?** It replaces Boot's default filters; use `scanBasePackages`.
- **Is a wide scan harmful?** Slower startup, unintended beans.
- **Trap:** "Having `@Service` guarantees a bean." Only if the class is within the scan range.
