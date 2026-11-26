---
title: "How do you package a shared internal library as a Spring Boot starter for many services?"
level: senior
access: pro
order: 100
tags: [auto-configuration, starter, library]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-auto-configuration-how-it-works, springbootapplication-and-starters, spring-boot-property-precedence-configurationproperties]
---

## Short answer

Split it into two modules: `acme-xyz-spring-boot-autoconfigure` holds the `@AutoConfiguration` and `@ConfigurationProperties` classes, and `acme-xyz-spring-boot-starter` is just a pom pulling in the autoconfigure module and the required libraries. Register the class in `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`, guard every bean with `@ConditionalOnMissingBean` so consuming services can override it, and provide an `@ConditionalOnProperty` switch to disable it. Don't rely on component scanning, since the library's package is not under the app's package.

## Deep dive

```java
@AutoConfiguration
@ConditionalOnClass(RestClient.class)
@ConditionalOnProperty(prefix = "acme.audit", name = "enabled", matchIfMissing = true)
@EnableConfigurationProperties(AuditProperties.class)
public class AuditAutoConfiguration {
    @Bean
    @ConditionalOnMissingBean
    AuditClient auditClient(AuditProperties props, RestClient.Builder builder) {
        return new AuditClient(builder.baseUrl(props.url()).build(), props.timeout());
    }
}
```

What separates a good starter from an annoying one:

- **Overridable:** every bean has `@ConditionalOnMissingBean`; never force `@Primary`.
- **Minimal dependencies:** optional libraries are declared `optional` and paired with `@ConditionalOnClass` so features activate only when the app has them.
- **No package scanning:** no broad `@ComponentScan` or `@EnableJpaRepositories` that leaks into the app.
- **Metadata:** add `spring-boot-configuration-processor` so IDEs suggest properties.
- **Tests:** use `ApplicationContextRunner` to check each conditional branch without booting a real app.

```java
new ApplicationContextRunner()
    .withConfiguration(AutoConfigurations.of(AuditAutoConfiguration.class))
    .withPropertyValues("acme.audit.enabled=false")
    .run(ctx -> assertThat(ctx).doesNotHaveBean(AuditClient.class));
```

For versioning, manage it through an internal BOM and align with the Spring Boot line (e.g. starter 3.x only for Boot 3.x).

## Tips & follow-ups

- Naming: third-party starters use `xyz-spring-boot-starter`; the `spring-boot-starter-*` prefix is reserved for Spring itself.
- Follow-up: how to add metrics/health without forcing Actuator? `@ConditionalOnClass` on an Actuator class.
- Senior point: discuss the cost of shared libraries (version lock-in, coupling) and keep the API small.
- **Common misconception:** "a `@Configuration` in the jar gets picked up automatically". Without the imports file and outside the scan path, Boot never loads it.
