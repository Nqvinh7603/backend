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

Spring Framework is the core: IoC, DI, AOP, MVC. Spring Boot runs on Spring and takes care of configuration: starters, auto-configuration, an embedded server.

| | Spring Framework | Spring Boot |
|---|---|---|
| Configuration | You declare every bean | Auto-configuration |
| Dependencies | You pick libraries and versions | Starters |
| Running | Build a WAR, deploy to a server | `java -jar`, embedded Tomcat |

**3 points to say:**

1. Boot runs on Spring, it does not replace it.
2. Starters and auto-configuration cut configuration.
3. Embedded server, run with `java -jar`.

## 1. Setting up a REST API in plain Spring and in Boot

To get one JSON endpoint out of plain Spring, you pick a version for each library, declare `DispatcherServlet`, `DataSource` and `TransactionManager`, build a WAR and deploy it to a Tomcat you installed. With Boot, the startup code is just this class:

```java
@SpringBootApplication
public class ShopApplication {
    public static void main(String[] args) {
        SpringApplication.run(ShopApplication.class, args);
    }
}
```

The DB address and credentials go in `application.yml`. Controllers, `@Service` and `@Transactional` are written exactly as in plain Spring, because Spring is still what runs underneath.

## 2. Starters and auto-configuration do the setup for you

A starter is one dependency that pulls in a group of libraries with matching versions. At startup, auto-configuration looks at the classpath and creates default beans: a `DispatcherServlet` if Spring MVC is there, a `DataSource` if the JDBC libraries are. Tomcat is packed inside the jar. For health checks and metrics, add the Actuator starter.

## 3. Declare your own `DataSource` and Boot skips the default

Boot's default beans carry `@ConditionalOnMissingBean`, so they are created only when you have no bean of that type. If all you want is a different URL or pool size, change a property.

## Follow-up questions

- **Can you write a Spring app without Boot?** Yes, but configuration, versions and the server are all yours to manage.
- **What do Boot 3 and Boot 4 need?** Java 17 or later and the `jakarta.*` packages. Boot 4 runs on Spring Framework 7.
- **Trap:** Saying Boot replaces Spring shows a gap in the basics, since IoC, DI and transactions in a Boot app all come from Spring Framework.
