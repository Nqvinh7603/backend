---
title: "What does @SpringBootApplication consist of? How is a starter different from auto-configuration?"
level: junior
access: free
order: 210
subtopic: boot-config
tags: [spring-boot, starter, auto-configuration]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-auto-configuration-how-it-works, spring-boot-property-precedence-configurationproperties, custom-spring-boot-starter-auto-configuration, spring-component-scan-base-package]
quiz:
  question: "You want to switch a Spring Boot web app from Tomcat to Jetty. What is the right way?"
  options:
    - "Add `@EnableJetty` to the main class"
    - "Write a `@Bean` that builds a Jetty server and keep the starter"
    - "Exclude `spring-boot-starter-tomcat` and add `spring-boot-starter-jetty`"
    - "Set `server.type=jetty` in `application.yml`"
  answer: 2
  why: "A starter only brings libraries in; auto-config looks at the classpath to pick the server. Swap the starter and auto-config builds Jetty; no annotation or property selects the server."
---

## Short answer

**`@SpringBootApplication`** combines `@SpringBootConfiguration`, **`@EnableAutoConfiguration`** and **`@ComponentScan`**. A **starter** just brings in compatible libraries; **auto-configuration** decides which beans to create based on the classpath.

```mermaid
flowchart TD
  A["@SpringBootApplication"] --> C["@SpringBootConfiguration"]
  A --> E["@EnableAutoConfiguration"]
  A --> S["@ComponentScan<br/>main package downward"]
  T["Starter: brings libraries"] -->|"on the classpath"| E
  E -->|"creates beans"| B["DataSource, Tomcat..."]
```

**3 points to say:**

1. **`@SpringBootApplication`** = configuration + **auto-config** + **component scan**.
2. The **starter** brings libraries, **auto-config** creates beans; switch Tomcat to Jetty by **swapping the starter**.
3. A misplaced `main` class is the most common **"bean not found"** cause, since scanning goes only from its package downward.

## 1. How does a starter differ from auto-configuration?

| Criterion | Starter | Auto-configuration |
|---|---|---|
| What it is | A pom bundling dependencies | A conditional `@AutoConfiguration` class |
| Job | Put libraries on the classpath | Create beans when conditions match |
| Example | `spring-boot-starter-web` pulls Spring MVC, Jackson, Tomcat | Creates the `DispatcherServlet`, the Tomcat server factory |

Library versions are managed by the `spring-boot-dependencies` BOM, so you usually don't write versions.

## 2. Common customizations?

```properties
server.port=8081                          # 0 = random port, handy for tests
spring.main.web-application-type=none     # no web server (batch, consumer)
```

Turn off one auto-configuration: `@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)`, or the `spring.autoconfigure.exclude` property.

## 3. How do you swap Tomcat for Jetty?

Exclude `spring-boot-starter-tomcat` from the web starter and add `spring-boot-starter-jetty`:

```xml
<artifactId>spring-boot-starter-web</artifactId>
<exclusions><exclusion>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-tomcat</artifactId>
</exclusion></exclusions>
```

Auto-configuration sees Jetty on the classpath and no Tomcat, so it creates a Jetty server.

## Follow-up questions

- **Which auto-configurations are on, and why?** Run with `--debug` to see the condition evaluation report.
- **No web dependency at all?** Boot picks `NONE` itself; `web-application-type` is only for forcing it.
- **Mixing the web and webflux starters?** Boot picks MVC; only mix them if you understand that.
- **Trap:** "Starters contain configuration." A starter is little more than a pom; the logic lives in the autoconfigure module.

::::deep[Changes in Spring Boot 4]
Spring Boot 4 splits auto-configuration into smaller per-technology modules, so some classes changed package (for example `DataSourceAutoConfiguration` now lives in the `spring-boot-jdbc` module, package `org.springframework.boot.jdbc.autoconfigure`). Using `exclude = X.class` instead of a fully qualified string lets the IDE flag renamed classes. Boot 4 also dropped Undertow support; Tomcat and Jetty remain.
::::
