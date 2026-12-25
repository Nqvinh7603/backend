---
title: "How do you package a shared internal library as a Spring Boot starter for many services?"
level: senior
access: pro_only
order: 260
subtopic: boot-config
tier: extended
tags: [auto-configuration, starter, library]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-auto-configuration-how-it-works, springbootapplication-and-starters, spring-boot-property-precedence-configurationproperties]
quiz:
  question: "An internal starter creates an `AuditClient` bean in its auto-configuration. A service using the starter wants to declare its own `AuditClient`. What must the starter do?"
  options:
    - "Put `@ConditionalOnMissingBean` on the bean so the service's bean wins"
    - "Put `@Primary` on the starter's bean so Spring always picks it"
    - "Place the starter in a sub-package of the service so component scan finds it"
    - "Nothing: Spring overrides same-named beans in load order"
  answer: 0
  why: "Auto-config runs after the application's beans; `@ConditionalOnMissingBean` makes the default back off when the service has its own. `@Primary` does the opposite and forces the starter's bean."
  wrong:
    - "`@Primary` makes the starter's bean win when both exist, forcing the default on the service, the opposite of the goal."
    - "A starter is a separate jar loaded via `AutoConfiguration.imports`, not component scan. Scanning would not make the service's bean win."
    - "Spring Boot disables bean overriding by default: two same-named beans fail startup, and different names leave two beans of one type."
---

## Short answer

Split an **autoconfigure module** (code) from a **starter module** (just a pom), registered in **`AutoConfiguration.imports`**. Wrap every bean in **`@ConditionalOnMissingBean`** so services can still override it.

```mermaid
flowchart TD
  S["Service adds starter"] --> P["Starter: pom only"]
  P --> A["Autoconfigure module"]
  A -->|"AutoConfiguration.imports"| C["@AutoConfiguration"]
  C -->|"service has no bean"| B["Default bean"]
  C -->|"service declares its own"| O["Service's bean wins"]
```


**3 points to say:**

1. Two modules: autoconfigure and starter.
2. Register via the imports file, not scanning.
3. Every bean gets `@ConditionalOnMissingBean`.

## 1. How are the modules laid out?

Like a borrowed tool kit: the box (starter) only lists what is inside, while the assembly guide (autoconfigure) says how to put it together.

- **`acme-audit-spring-boot-autoconfigure`**: config code, properties, conditions.
- **`acme-audit-spring-boot-starter`**: an empty pom that only declares dependencies.
- **Registration**: `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`.

Don't rely on component scanning: the library's package is not under the app's package.

## 2. What does an auto-configuration look like?

```java
@AutoConfiguration
@ConditionalOnProperty(prefix = "acme.audit", name = "enabled", matchIfMissing = true)
@EnableConfigurationProperties(AuditProperties.class)
public class AuditAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    AuditClient auditClient(AuditProperties p) { return new AuditClient(p.url()); }
}
```

## 3. How do you test it?

Use **`ApplicationContextRunner`**: check each condition branch without starting a real app.

```java
new ApplicationContextRunner()
    .withConfiguration(AutoConfigurations.of(AuditAutoConfiguration.class))
    .withPropertyValues("acme.audit.enabled=false")
    .run(ctx -> assertThat(ctx).doesNotHaveBean(AuditClient.class));
```

## Follow-up questions

- **Naming?** Third parties use `xyz-spring-boot-starter`; `spring-boot-starter-*` is reserved for Spring.
- **Optional libraries?** Mark them `optional` and add `@ConditionalOnClass`.
- **Trap:** "A `@Configuration` in the jar gets picked up automatically." Without the imports file, Boot never loads it.
