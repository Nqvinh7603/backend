---
title: "What does @SpringBootApplication consist of? How is a starter different from auto-configuration?"
level: junior
access: free
order: 70
tags: [spring-boot, starter, auto-configuration]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-auto-configuration-how-it-works, spring-boot-property-precedence-configurationproperties, custom-spring-boot-starter-auto-configuration]
---

## Short answer

`@SpringBootApplication` combines three annotations: `@SpringBootConfiguration` (a `@Configuration`), `@EnableAutoConfiguration` (turns auto-configuration on) and `@ComponentScan` (scans the main class's package and below). A starter is just a dependency that bundles compatible libraries, e.g. `spring-boot-starter-web` brings Spring MVC, Jackson and Tomcat. Auto-configuration is code that configures beans based on what is on the classpath; the starter brings the libraries in, auto-configuration decides which beans to create.

## Deep dive

Because `@ComponentScan` starts at the main class's package, put the `main` class in the root package (e.g. `com.acme.shop`). Putting it in a sub-package is a common cause of "bean not found" errors.

Typical customisations:

```properties
server.port=8081                     # change port; 0 = random port (handy in tests)
spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration
spring.main.web-application-type=none   # run without a web server (batch, consumer)
```

Or exclude in code: `@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)`.

Switching Tomcat to Jetty: exclude `spring-boot-starter-tomcat` from the web starter and add `spring-boot-starter-jetty`. Auto-configuration sees Jetty classes on the classpath and no Tomcat, so it creates a Jetty server factory.

```xml
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-web</artifactId>
  <exclusions><exclusion>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-tomcat</artifactId>
  </exclusion></exclusions>
</dependency>
```

Library versions inside starters are managed by the `spring-boot-dependencies` BOM, so you usually omit versions and should avoid overriding them without a reason.

## Tips & follow-ups

- Follow-up: to see which auto-configs matched and why, run with `--debug` and read the condition evaluation report.
- Scoring point: with no web dependency Boot already picks `NONE`; `web-application-type` only forces it.
- Know that `spring-boot-starter-webflux` uses Netty, and that if both web starters are present Boot picks MVC.
- **Common misconception:** "the starter contains the configuration". A starter is mostly just a pom; the logic lives in the autoconfigure module.
