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
---

## Short answer

**Component scanning** walks the classpath, finds classes with `@Component` (and `@Service`, `@Repository`…) and registers them as beans. Spring Boot **scans from the main class's package downward**; a "bean not found" usually means the class sits **outside** that range.

```mermaid
flowchart TD
  A["com.shop.Application<br/>@SpringBootApplication"] -->|"scans down"| O["com.shop.order"]
  A -->|"scans down"| P["com.shop.payment"]
  X["com.common.AuditService"] -->|"out of range"| N["No bean found"]
```

**3 points to say:**

1. Scanning finds **stereotype**-annotated classes in the given packages and creates beans.
2. Spring Boot scans **from the `@SpringBootApplication` class's package downward**.
3. Bean out of range: move the main class, use **`@Import`** or **`scanBasePackages`**; shared libraries should use **auto-configuration**, not scanning.

## 1. What if there were no component scanning?

Every bean would be declared by hand with `@Bean`, and each new class means editing a configuration file:

```java
@Configuration
class AppConfig {
    @Bean UserService userService(UserRepository r) { return new UserService(r); }
    @Bean OrderService orderService(PaymentService p) { return new OrderService(p); }
    // ... 50 more beans
}
```

With scanning, putting `@Service` on the class is enough.

## 2. What is the default scan range?

```text
com.acme.shop.ShopApplication      ← @SpringBootApplication here
com.acme.shop.order.OrderService   ← scanned
com.acme.common.IdGenerator        ← NOT scanned (sibling package)
```

Fixes, in order of preference:

- **Move the main class** up to the root package (`com.acme`).
- **`@Import(IdGenerator.class)`** when you only need a few classes.
- **`scanBasePackages = "com.acme"`** when you really need a wider scan.

## 3. Should a shared library rely on scanning?

**No.** Requiring every service to use the right package so the library "just shows up" is a hidden constraint. A library should ship **auto-configuration** (registered in `META-INF/spring/...AutoConfiguration.imports`): the app just adds the dependency and can still override the beans.

## 4. How do you exclude classes from the scan?

```java
@ComponentScan(excludeFilters = @ComponentScan.Filter(
    type = FilterType.REGEX, pattern = "com\\.acme\\.legacy\\..*"))
```

More common: switch beans per environment with `@Profile` or `@ConditionalOnProperty` instead of excluding them from the scan.

## Follow-up questions

- **Is adding a `@ComponentScan` next to `@SpringBootApplication` a problem?** It replaces Boot's default filters (`TypeExcludeFilter`, `AutoConfigurationExcludeFilter`) and may pick up auto-config classes by mistake; use `scanBasePackages` instead.
- **Does scanning slow down startup?** Scanning a very wide package (`com`) costs time and creates unintended beans; keep the range narrow.
- **Do test slices like `@WebMvcTest` scan every bean?** No, only web-layer beans; services must be mocked.
- **Trap:** "If it has `@Service`, it's definitely a bean." Only if the class is in a scanned package or is `@Import`ed.
