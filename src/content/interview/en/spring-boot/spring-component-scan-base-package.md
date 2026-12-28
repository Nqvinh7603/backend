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

Component scan finds classes with `@Component` (including `@Service` and `@Repository`) and creates beans. Boot scans only from the main class's package downward, so a class outside it never becomes a bean.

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

## 1. Boot scans only from the main class's package down

The app stops at startup with `required a bean of type 'com.acme.common.IdGenerator' that could not be found`. You open `IdGenerator` and `@Service` is right there. Look at the packages next:

```text
com.acme.shop.ShopApplication      ← @SpringBootApplication
com.acme.shop.order.OrderService   ← scanned
com.acme.common.IdGenerator        ← NOT scanned
```

The main class is in `com.acme.shop`, so Spring searches `com.acme.shop` and its sub-packages. `com.acme.common` is a sibling, and Spring never reads the annotations in it.

## 2. Move the main class up to the root package `com.acme`

Try this first. With the main class in `com.acme`, both `shop` and `common` are scanned, and entities and Spring Data repositories are looked up from there too.

If you only need one or two outside classes, put `@Import(IdGenerator.class)` on a configuration class. When the main class can't move, use `@SpringBootApplication(scanBasePackages = "com.acme")`.

## 3. Shared libraries should ship auto-configuration

If a library counts on scanning, every service using it must keep its main class in the right package, and a newcomer has no way of knowing that. With auto-configuration, a service adds the dependency and gets the bean, and can still declare its own to replace it.

## Follow-up questions

- **Is it a problem to add `@ComponentScan` next to `@SpringBootApplication`?** Yes, it replaces Boot's own scan, so the default filters are lost. Use `scanBasePackages`.
- **Is a wide scan harmful?** Startup is slower and you may get beans you didn't want.
- **Trap:** Adding `@Component` next to `@Service` won't fix a missing bean, because `@Service` already is a `@Component`. Check the package first.
