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

`@SpringBootApplication` combines `@SpringBootConfiguration`, `@EnableAutoConfiguration` and `@ComponentScan`. A starter only brings libraries in; auto-configuration looks at the classpath and decides which beans to create.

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

## 1. `@SpringBootApplication` scans from the main class's package

Put `ShopApplication` in `com.shop` and `@ComponentScan` finds `com.shop.order.OrderService`, while a class in `com.payment` never becomes a bean. As for the other two, `@SpringBootConfiguration` lets you declare `@Bean` methods right in the main class, and `@EnableAutoConfiguration` turns on bean creation based on the classpath.

## 2. Starters pull in libraries, auto-configuration creates beans

`spring-boot-starter-webmvc` (called `spring-boot-starter-web` in Boot 3) is little more than a pom that pulls in Spring MVC, Jackson and Tomcat. Creating the `DispatcherServlet` and starting Tomcat is done by auto-configuration classes. Each one has conditions attached, such as running only when Tomcat is on the classpath.

## 3. Replacing Tomcat with Jetty in `pom.xml`

Since the classpath decides the server, exclude Tomcat from the web starter:

```xml
<artifactId>spring-boot-starter-webmvc</artifactId>
<exclusions><exclusion>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-tomcat</artifactId>
</exclusion></exclusions>
```

Then add the `spring-boot-starter-jetty` dependency. On the next start, auto-config sees Jetty and builds a Jetty server. Boot has no annotation or property for choosing the server.

## 4. Startup settings you will use often

- `server.port=8081` changes the port; 0 means a random one.
- `spring.main.web-application-type=none` is for apps that need no web server.
- `@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)` turns off one auto-config.

## Follow-up questions

- **How do you see which auto-configs are on?** Run the app with `--debug`; the log lists each one and why it did or didn't apply.
- **Why don't starters need a version?** Spring Boot's BOM manages it.
- **Trap:** People open a starter looking for the Tomcat setup and find nothing. That code lives in auto-configuration; the starter only declares dependencies.
