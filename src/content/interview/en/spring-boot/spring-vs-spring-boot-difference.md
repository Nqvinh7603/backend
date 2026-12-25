---
title: "What is the difference between Spring and Spring Boot?"
level: junior
access: pro
order: 210
subtopic: boot-config
tags: [spring-boot, spring-framework, starter]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, spring-boot-auto-configuration-how-it-works]
quiz:
  question: "A Spring Boot app has `spring-boot-starter-data-jpa`. You declare your own `DataSource` bean. What happens?"
  options:
    - "Startup fails because there are two `DataSource` beans"
    - "Boot uses your `DataSource` and does not create the default one"
    - "Boot ignores your bean and keeps the one built from `application.yml`"
    - "You must drop Spring Boot and go back to plain Spring to configure it yourself"
  answer: 1
  why: "Auto-configuration creates a default bean only when you have not declared one of that type. Declare your own and Boot backs off. Boot is ready-made configuration on top of Spring, and all of it can be overridden."
  wrong:
    - "The default bean is guarded by `@ConditionalOnMissingBean`, so it is not created when yours exists."
    - "The other way round: the bean you declare wins and the default configuration backs off."
    - "Boot runs on Spring, so you still declare beans as in plain Spring. No need to drop Boot."
---

## Short answer

**Spring Framework** is the core: IoC, DI, AOP, MVC. **Spring Boot** does not replace Spring; it runs on Spring and provides **ready-made configuration**: starters, auto-configuration, an embedded server.

| | Spring Framework | Spring Boot |
|---|---|---|
| Configuration | You declare every bean | Auto-configuration |
| Dependencies | You pick libraries and versions | Starters |
| Running | Build a WAR, deploy to a server | `java -jar`, embedded Tomcat |

**3 points to say:**

1. Boot runs on Spring, it does not replace it.
2. Starters and auto-configuration cut configuration.
3. Embedded server, run with `java -jar`.

## 1. What does Spring Boot add?

Spring is a box of computer parts, Boot is the assembled machine: plug it in and it runs, and you can still swap any part.

- **Starters**: one dependency pulls a group of libraries with matching versions.
- **Auto-configuration**: a library on the classpath gets its default beans created.
- **Embedded server**: Tomcat lives inside the jar.
- **Actuator**: health and metrics out of the box.

## 2. How does the code differ?

```java
@SpringBootApplication
public class ShopApplication {
    public static void main(String[] args) {
        SpringApplication.run(ShopApplication.class, args);
    }
}
```

In plain Spring you declare `DispatcherServlet`, `DataSource` and `TransactionManager` yourself. Boot creates them; you only fill in `application.yml`.

## 3. Can the defaults be overridden?

Yes. Declare a bean of the same type and Boot **backs off**, or change values through properties.

## Follow-up questions

- **Can you write a Spring app without Boot?** Yes, but you configure everything yourself.
- **What does Boot 3 need?** Java 17 or later and the `jakarta.*` packages.
- **Trap:** "Spring Boot is a different framework that replaces Spring." Boot is only ready-made configuration on top of Spring.
