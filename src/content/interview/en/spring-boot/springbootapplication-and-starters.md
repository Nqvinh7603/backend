---
title: "What does @SpringBootApplication consist of? How is a starter different from auto-configuration?"
level: junior
access: pro
order: 220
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
  wrong:
    - "Spring Boot has no `@EnableJetty` annotation. The server is chosen by the libraries on the classpath."
    - "The default web starter pulls in Tomcat, not Jetty. The job is to swap the dependency; Boot then builds Jetty itself."
    - "There is no `server.type` property. Boot picks the server from the classpath, not from configuration."
---

## Short answer

**`@SpringBootApplication`** combines `@SpringBootConfiguration`, **`@EnableAutoConfiguration`** and **`@ComponentScan`**. A **starter** only brings libraries in; **auto-configuration** decides which beans to create based on the classpath.

```mermaid
flowchart TD
  A["@SpringBootApplication"] --> C["@SpringBootConfiguration"]
  A --> E["@EnableAutoConfiguration"]
  A --> S["@ComponentScan<br/>main package downward"]
  T["Starter: brings libraries"] -->|"on the classpath"| E
  E -->|"creates beans"| B["DataSource, Tomcat..."]
```


**3 points to say:**

1. Three annotations in one.
2. Starters bring libraries, auto-config makes beans.
3. Switch Tomcat to Jetty by switching starters.

## 1. Starter vs auto-configuration?

Like buying a hotpot ingredient kit (starter) and a chef looking at the ingredients to decide what to cook (auto-config).

| | Starter | Auto-configuration |
|---|---|---|
| What | A pom bundling dependencies | A conditional class |
| Job | Puts libraries on the classpath | Creates beans if conditions match |
| Example | `spring-boot-starter-webmvc` (Boot 3: `spring-boot-starter-web`) | Creates `DispatcherServlet`, Tomcat |

## 2. How do you switch Tomcat to Jetty?

Exclude `spring-boot-starter-tomcat`, add `spring-boot-starter-jetty`:

```xml
<artifactId>spring-boot-starter-webmvc</artifactId>
<exclusions><exclusion>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-tomcat</artifactId>
</exclusion></exclusions>
```

Auto-config sees Jetty on the classpath and creates a Jetty server.

## 3. Common tweaks?

- `server.port=8081` (0 means a random port).
- `spring.main.web-application-type=none` for apps without a web server.
- Disable an auto-config: `@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)`.

## Follow-up questions

- **See which auto-configs are on?** Run with `--debug`.
- **Why no versions needed?** Spring Boot's BOM manages them.
- **Trap:** "Starters contain configuration." A starter is little more than a pom.
