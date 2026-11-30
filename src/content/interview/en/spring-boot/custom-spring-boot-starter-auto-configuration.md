---
title: "How do you package a shared internal library as a Spring Boot starter for many services?"
level: senior
access: pro
order: 350
subtopic: boot-config
tags: [auto-configuration, starter, library]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-auto-configuration-how-it-works, springbootapplication-and-starters, spring-boot-property-precedence-configurationproperties]
---

## Short answer

Split it into two modules: **autoconfigure** holds the `@AutoConfiguration` and `@ConfigurationProperties` classes, and the **starter** is just a pom that pulls in autoconfigure plus the needed libraries. Register the class in the **`AutoConfiguration.imports`** file, guard every bean with **`@ConditionalOnMissingBean`** so consuming services can override it, and add an off switch with `@ConditionalOnProperty`.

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

## Summary

- Two modules: autoconfigure (code) and starter (pom).
- Register in `AutoConfiguration.imports`; don't rely on component scanning.
- Every bean `@ConditionalOnMissingBean`, with an `enabled` switch.
- Test with `ApplicationContextRunner`.

## Follow-up questions

- **Naming?** Third parties use `xyz-spring-boot-starter`; `spring-boot-starter-*` is reserved for Spring itself.
- **Add metrics/health without forcing Actuator on the app?** Guard that part with `@ConditionalOnClass` pointing at an Actuator class.
- **Versioning?** An internal BOM that follows the Spring Boot line (starter 4.x for Boot 4.x).
- **Trap:** "A `@Configuration` inside the jar is picked up automatically." Without the imports file and outside the scan path, Boot never loads it.

::::deep[The cost of a shared library]
A shared library brings coupling: every service is locked to its version and has to upgrade in step. Keep the API small, keep transitive dependencies few, and respect the app's decisions (overridable, switchable). That is what separates someone who has maintained a real starter from someone who only knows the syntax.
::::
