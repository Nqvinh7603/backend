---
title: "How do you package a shared internal library as a Spring Boot starter for many services?"
level: senior
access: pro
order: 250
subtopic: boot-config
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
---

## Short answer

Split an **autoconfigure module** (code) from a **starter module** (just a pom) and register the class in **`AutoConfiguration.imports`**. Wrap every bean in **`@ConditionalOnMissingBean`** so the consuming service can still override it.

```mermaid
flowchart TD
  S["Service adds starter"] --> P["Starter: pom only"]
  P --> A["Autoconfigure module"]
  A -->|"AutoConfiguration.imports"| C["@AutoConfiguration"]
  C -->|"service has no bean"| B["Default bean"]
  C -->|"service declares its own"| O["Service's bean wins"]
```

**3 points to say:**

1. **Two modules**: autoconfigure holds `@AutoConfiguration` and `@ConfigurationProperties`; the starter is only a pom pulling in autoconfigure plus libraries.
2. Register in **`AutoConfiguration.imports`**; don't rely on component scanning.
3. Every bean is **`@ConditionalOnMissingBean`**, with an `@ConditionalOnProperty` (`enabled`) switch; test with **`ApplicationContextRunner`**.

## 1. How are the modules laid out?

- **`acme-audit-spring-boot-autoconfigure`**: configuration code, properties, conditions.
- **`acme-audit-spring-boot-starter`**: an empty pom that only declares dependencies.
- **Registration**: `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`, one class name per line.

Don't rely on component scanning: the library's package is not under the app's package, so it is never scanned.

## 2. What does an auto-configuration look like?

```java
@AutoConfiguration
@ConditionalOnClass(RestClient.class)
@ConditionalOnProperty(prefix = "acme.audit", name = "enabled", matchIfMissing = true)
@EnableConfigurationProperties(AuditProperties.class)
public class AuditAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    AuditClient auditClient(AuditProperties p, RestClient.Builder b) {
        return new AuditClient(b.baseUrl(p.url()).build(), p.timeout());
    }
}
```

## 3. What separates a good starter from an annoying one?

- **Overridable**: every bean is `@ConditionalOnMissingBean`; no forced `@Primary`.
- **Minimal dependencies**: optional libraries are marked `optional`, paired with `@ConditionalOnClass`.
- **No broad scanning**: no `@ComponentScan` or `@EnableJpaRepositories` leaking into the app.
- **Metadata**: `spring-boot-configuration-processor` so the IDE suggests properties.

## 4. How do you test it?

Use **`ApplicationContextRunner`**: check each condition branch without starting a real app.

```java
new ApplicationContextRunner()
    .withConfiguration(AutoConfigurations.of(AuditAutoConfiguration.class))
    .withPropertyValues("acme.audit.enabled=false")
    .run(ctx -> assertThat(ctx).doesNotHaveBean(AuditClient.class));  // passes
```

## Follow-up questions

- **Naming?** Third parties use `xyz-spring-boot-starter`; `spring-boot-starter-*` is reserved for Spring itself.
- **Add metrics/health without forcing Actuator on the app?** Guard that part with `@ConditionalOnClass` pointing at an Actuator class.
- **Versioning?** An internal BOM that follows the Spring Boot line (starter 4.x for Boot 4.x).
- **Trap:** "A `@Configuration` inside the jar is picked up automatically." Without the imports file and outside the scan path, Boot never loads it.

::::deep[The cost of a shared library]
A shared library brings coupling: every service is locked to its version and has to upgrade in step. Keep the API small, keep transitive dependencies few, and respect the app's decisions (overridable, switchable). That is what separates someone who has maintained a real starter from someone who only knows the syntax.
::::
