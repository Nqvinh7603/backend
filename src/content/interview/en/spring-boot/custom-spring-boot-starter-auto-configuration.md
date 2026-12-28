---
title: "How do you package a shared internal library as a Spring Boot starter for many services?"
level: senior
access: pro_only
order: 310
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

Split it into two modules: autoconfigure holds the configuration code, and the starter is only a pom. Register the configuration class in `AutoConfiguration.imports`, and put `@ConditionalOnMissingBean` on the beans so a service can still supply its own.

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

## 1. The starter module, the autoconfigure module and the imports file

A service adds a single dependency, `acme-audit-spring-boot-starter`. That module has no classes. Its pom pulls in the audit library and `acme-audit-spring-boot-autoconfigure`, which holds the configuration code, properties and conditions.

Component scanning can't see those classes, because the library's package is outside the service's package. Boot finds them through this file in the autoconfigure jar, with one fully qualified class name per line:

`META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`

## 2. `@ConditionalOnMissingBean` lets a service replace the default bean

```java
@AutoConfiguration
@ConditionalOnProperty(prefix = "acme.audit", name = "enabled", matchIfMissing = true)
@EnableConfigurationProperties(AuditProperties.class)
public class AuditAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    AuditClient auditClient(AuditProperties p) { return new AuditClient(p.url()); }
}
```

Auto-configuration is evaluated after the service's own beans. If the service declares an `AuditClient`, the method above is skipped; otherwise it gets the default. With `acme.audit.enabled=false` the whole configuration class is left out.

## 3. Testing each condition with `ApplicationContextRunner`

This test turns the starter off with a property and checks that no `AuditClient` bean is created. It only builds a small context and doesn't start the whole application.

```java
new ApplicationContextRunner()
    .withConfiguration(AutoConfigurations.of(AuditAutoConfiguration.class))
    .withPropertyValues("acme.audit.enabled=false")
    .run(ctx -> assertThat(ctx).doesNotHaveBean(AuditClient.class));
```

Add another test for a service that declares its own `AuditClient`.

## Follow-up questions

- **How should a starter be named?** Use `xyz-spring-boot-starter`; the `spring-boot-starter-*` form is reserved for Spring.
- **What about optional libraries?** Mark them `optional` in the pom and add `@ConditionalOnClass`, so the bean only exists when the library does.
- **Trap:** If you forget the imports file, Boot skips the configuration class without a word. The service only fails where something needs an `AuditClient` injected.
